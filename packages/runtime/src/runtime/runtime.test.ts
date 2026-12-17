/// <reference types="node" />
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import type { SQLInputValue, SQLOutputValue } from "node:sqlite";

import type { GraphSpec, JsonObject } from "@badag/sdk";
import { drizzle } from "drizzle-orm/durable-sqlite";
import { describe, expect, it } from "vite-plus/test";

import { schema } from "../db/orchestrator/index.ts";
import { advanceWorkflow, getSnapshot, startWorkflow } from "./runtime.ts";
import type {
    WorkflowDatabase,
    WorkflowEventRow,
    WorkflowHooks,
} from "./types.ts";

const MIGRATION = readFileSync(
    new URL(
        "../db/orchestrator/migrations/0000_regular_agent_brand.sql",
        import.meta.url
    ),
    "utf-8"
).split("--> statement-breakpoint");

/**
 * A Durable Object SQLite stand-in over `node:sqlite`.
 *
 * The durable-sqlite Drizzle driver reads through `sql.exec`, `raw()` rows,
 * and `transactionSync`, which is the subset this adapter implements.
 */
function createDatabase(): WorkflowDatabase {
    const sqlite = new DatabaseSync(":memory:");

    for (const statement of MIGRATION) {
        const trimmed = statement.trim();

        if (trimmed.length > 0) {
            sqlite.exec(trimmed);
        }
    }

    const exec = (query: string, ...params: SQLInputValue[]) => {
        const prepared = sqlite.prepare(query);
        const columns = prepared.columns().map((column) => column.name);

        if (columns.length === 0) {
            prepared.run(...params);

            return {
                raw: () => ({ toArray: () => [] }),
                toArray: () => [],
            };
        }

        const rows: Record<string, SQLOutputValue>[] = prepared.all(...params);

        return {
            raw: () => ({
                toArray: () =>
                    rows.map((row) => columns.map((name) => row[name])),
            }),
            toArray: () => rows,
        };
    };

    const storage = {
        sql: { exec },
        transactionSync: (fn: () => unknown) => {
            sqlite.exec("BEGIN");

            try {
                const result = fn();

                sqlite.exec("COMMIT");

                return result;
            } catch (error) {
                sqlite.exec("ROLLBACK");
                throw error;
            }
        },
    };

    // SAFETY: the adapter implements the subset of DurableObjectStorage the
    // durable-sqlite Drizzle driver reads; the rest of the interface is unused.
    return drizzle(storage as never, { schema });
}

function createHooks() {
    const published: WorkflowEventRow[] = [];

    const finished: {
        runId: number;
        status: string;
        error: string | null;
        output: unknown;
    }[] = [];

    const hooks: WorkflowHooks = {
        childStatus: () => Promise.resolve(null),
        finishRun: (runId, status, error, output) => {
            finished.push({ error, output, runId, status });

            return Promise.resolve();
        },
        now: () => 1_700_000_000_000,
        publish: (event) => {
            published.push(event);
        },
        trigger: () => Promise.reject(new Error("no trigger in this test")),
    };

    return { finished, hooks, published };
}

interface TestNode {
    readonly config?: JsonObject;
    readonly key: string;
    readonly type: string;
}

const specOf = (key: string, nodes: TestNode[]): GraphSpec => ({
    edges: [],
    key,
    nodes: nodes.map((node) => ({
        config: node.config ?? {},
        key: node.key,
        type: node.type,
    })),
    revision: "rev-1",
    specVersion: 1,
});

describe("workflow runtime", () => {
    it("fails an empty graph instead of settling it as succeeded", async () => {
        const db = createDatabase();
        const { finished, hooks } = createHooks();
        const spec = specOf("empty", []);

        await startWorkflow({
            dagKey: spec.key,
            db,
            hooks,
            input: null,
            revision: spec.revision,
            runId: 1,
            spec,
        });

        const result = await advanceWorkflow(db, new Map(), hooks);
        const snapshot = await getSnapshot(db);

        expect(result.status).toBe("failed");
        expect(snapshot?.run.status).toBe("failed");
        expect(snapshot?.run.error).toBe("Workflow has no nodes");
        expect(finished).toStrictEqual([
            {
                error: "Workflow has no nodes",
                output: null,
                runId: 1,
                status: "failed",
            },
        ]);

        const runFailed = (snapshot?.events ?? []).find(
            (event) => event.type === "run-failed"
        );

        expect(runFailed?.data).toStrictEqual({
            error: "Workflow has no nodes",
        });
    });

    it("emits one node-failed event when a sensor exhausts its retries", async () => {
        const db = createDatabase();
        const { finished, hooks } = createHooks();

        const spec = specOf("sense", [
            {
                config: { pollIntervalMs: 1000, retries: 0, role: "waiter" },
                key: "wait",
                type: "sensor",
            },
        ]);

        await startWorkflow({
            dagKey: spec.key,
            db,
            hooks,
            input: null,
            revision: spec.revision,
            runId: 1,
            spec,
        });

        const implementations = new Map([
            [
                "wait",
                {
                    run: () => {
                        throw new Error("predicate exploded");
                    },
                },
            ],
        ]);

        // SAFETY: the test implementation satisfies the erased shape the
        // runtime reads (`run`); the schema field is optional.
        const result = await advanceWorkflow(
            db,
            implementations as never,
            hooks
        );

        const snapshot = await getSnapshot(db);

        const failures = (snapshot?.events ?? []).filter(
            (event) => event.type === "node-failed"
        );

        expect(result.status).toBe("failed");
        expect(failures).toHaveLength(1);
        expect(failures[0]?.data).toStrictEqual({
            error: "predicate exploded",
        });
        expect(snapshot?.nodes[0]?.status).toBe("failed");
        expect(finished[0]).toMatchObject({
            error: "predicate exploded",
            status: "failed",
        });
    });

    it("retries a failing task and reports each attempt once", async () => {
        const db = createDatabase();
        const { finished, hooks } = createHooks();

        const spec = specOf("retry", [
            { config: { retries: 1 }, key: "work", type: "task" },
        ]);

        await startWorkflow({
            dagKey: spec.key,
            db,
            hooks,
            input: null,
            revision: spec.revision,
            runId: 1,
            spec,
        });

        const implementations = new Map([
            [
                "work",
                {
                    run: () => {
                        throw new Error("nope");
                    },
                },
            ],
        ]);

        // SAFETY: the erased implementation map only needs `run`.
        await advanceWorkflow(db, implementations as never, hooks);

        const snapshot = await getSnapshot(db);

        const failures = (snapshot?.events ?? []).filter(
            (event) => event.type === "node-failed"
        );

        expect(failures).toHaveLength(2);
        expect(snapshot?.nodes[0]?.attempt).toBe(2);
        expect(snapshot?.run.status).toBe("failed");
        expect(finished).toHaveLength(1);
    });

    it("stores successful node outputs as the run output", async () => {
        const db = createDatabase();
        const { finished, hooks } = createHooks();
        const spec = specOf("compute", [{ key: "extract", type: "task" }]);

        await startWorkflow({
            dagKey: spec.key,
            db,
            hooks,
            input: null,
            revision: spec.revision,
            runId: 1,
            spec,
        });

        const implementations = new Map([
            ["extract", { run: () => ({ rows: 3 }) }],
        ]);

        // SAFETY: the erased implementation map only needs `run`.
        const result = await advanceWorkflow(
            db,
            implementations as never,
            hooks
        );

        const snapshot = await getSnapshot(db);

        expect(result).toMatchObject({ nextWakeAt: null, status: "succeeded" });
        expect(snapshot?.run.status).toBe("succeeded");
        expect(snapshot?.run.output).toStrictEqual({ extract: { rows: 3 } });
        expect(finished).toStrictEqual([
            {
                error: null,
                output: { extract: { rows: 3 } },
                runId: 1,
                status: "succeeded",
            },
        ]);
    });

    it("publishes a ctx.log line before the task settles", async () => {
        const db = createDatabase();
        const { hooks, published } = createHooks();
        const spec = specOf("log", [{ key: "extract", type: "task" }]);

        await startWorkflow({
            dagKey: spec.key,
            db,
            hooks,
            input: null,
            revision: spec.revision,
            runId: 1,
            spec,
        });

        let atLog: string[] = [];

        const implementations = new Map([
            [
                "extract",
                {
                    run: ({ log }: { log: (message: string) => void }) => {
                        log("pulled vendor prices");

                        // Inside the running task, before it returns.
                        atLog = published.map((event) => event.type);

                        return "ok";
                    },
                },
            ],
        ]);

        // SAFETY: the erased implementation map only needs `run`.
        await advanceWorkflow(db, implementations as never, hooks);

        expect(atLog).toContain("node-log");
        expect(atLog).not.toContain("node-succeeded");

        expect(published.map((event) => event.type)).toStrictEqual([
            "run-started",
            "node-started",
            "node-log",
            "node-succeeded",
            "run-succeeded",
        ]);
    });

    it("emits node-started for waiter nodes before node-waiting", async () => {
        const db = createDatabase();
        const { hooks, published } = createHooks();

        const spec = specOf("wait", [
            {
                config: { durationMs: 1000, role: "waiter" },
                key: "pause",
                type: "delay",
            },
        ]);

        await startWorkflow({
            dagKey: spec.key,
            db,
            hooks,
            input: null,
            revision: spec.revision,
            runId: 1,
            spec,
        });

        // SAFETY: the erased implementation map only needs `run`.
        await advanceWorkflow(db, new Map() as never, hooks);

        expect(published.map((event) => event.type)).toStrictEqual([
            "run-started",
            "node-started",
            "node-waiting",
        ]);
    });

    it("returns only events after a given id when replaying", async () => {
        const db = createDatabase();
        const { hooks } = createHooks();
        const spec = specOf("tail", [{ key: "extract", type: "task" }]);

        await startWorkflow({
            dagKey: spec.key,
            db,
            hooks,
            input: null,
            revision: spec.revision,
            runId: 1,
            spec,
        });

        // SAFETY: the erased implementation map only needs `run`.
        await advanceWorkflow(
            db,
            new Map([["extract", { run: () => "ok" }]]) as never,
            hooks
        );

        const snapshot = await getSnapshot(db);
        const events = snapshot?.events ?? [];
        const firstId = events[0]?.id;

        expect(events.length).toBeGreaterThan(1);
        expect(firstId).toBeDefined();

        const tail = await getSnapshot(db, firstId);

        expect(tail?.events).toStrictEqual(events.slice(1));
        expect(tail?.events[0]?.id).toBeGreaterThan(firstId ?? 0);
    });

    it("waits for an upstream router before skipping labeled nodes", async () => {
        const db = createDatabase();
        const { hooks } = createHooks();

        const spec: GraphSpec = {
            edges: [
                { from: "wait", to: "route" },
                { from: "route", label: "a", to: "a" },
                { from: "route", label: "b", to: "b" },
            ],
            key: "routes",
            nodes: [
                {
                    config: { durationMs: 1000, role: "waiter" },
                    key: "wait",
                    type: "delay",
                },
                { config: { role: "router" }, key: "route", type: "branch" },
                { config: {}, key: "a", type: "task" },
                { config: {}, key: "b", type: "task" },
            ],
            revision: "rev-1",
            specVersion: 1,
        };

        await startWorkflow({
            dagKey: spec.key,
            db,
            hooks,
            input: null,
            revision: spec.revision,
            runId: 1,
            spec,
        });

        const implementations = new Map([
            ["route", { run: () => ["a"] }],
            ["a", { run: () => "a-ok" }],
            ["b", { run: () => "b-ok" }],
        ]);

        // SAFETY: the erased implementation map only needs `run`.
        await advanceWorkflow(db, implementations as never, hooks);

        const before = await getSnapshot(db);

        const beforeStatus = new Map(
            before?.nodes.map((node) => [node.key, node.status] as const)
        );

        expect(beforeStatus.get("a")).not.toBe("skipped");
        expect(beforeStatus.get("b")).not.toBe("skipped");

        const laterHooks: WorkflowHooks = {
            ...hooks,
            now: () => 1_700_000_002_000,
        };

        // SAFETY: the erased implementation map only needs `run`.
        const result = await advanceWorkflow(
            db,
            implementations as never,
            laterHooks
        );

        const after = await getSnapshot(db);

        const afterStatus = new Map(
            after?.nodes.map((node) => [node.key, node.status] as const)
        );

        expect(result.status).toBe("succeeded");
        expect(afterStatus.get("a")).toBe("succeeded");
        expect(afterStatus.get("b")).toBe("skipped");
    });
});
