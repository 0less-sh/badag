import { createGraph } from "@badag/core";
import type {
    GraphEdge,
    GraphNodeInput,
    AnyImplementation,
    BuiltDAG,
} from "@badag/core";
import { compileDags, dag, task } from "@badag/sdk";
import { describe, expect, it } from "vite-plus/test";

import { validateRegistry } from "./validate.ts";

function built(
    key: string,
    nodes: readonly GraphNodeInput[],
    implementations: readonly string[] = [],
    edges: readonly GraphEdge[] = []
): BuiltDAG {
    const graph = createGraph(key);

    graph._apply({ nodes, edges });

    return {
        spec: graph.spec(),
        implementations: new Map<string, AnyImplementation>(
            implementations.map((nodeKey) => [nodeKey, { run: () => nodeKey }])
        ),
        hash: () => Promise.resolve("hash"),
    };
}

describe(validateRegistry, () => {
    it("accepts a registry whose nodes all have what they need", () => {
        const etl = built(
            "etl",
            [
                { config: {}, key: "extract", type: "task" },
                {
                    config: { durationMs: 1000, role: "waiter" },
                    key: "settle",
                    type: "delay",
                },
                {
                    config: {
                        dagId: "report",
                        role: "compute",
                        waitForCompletion: true,
                    },
                    key: "notify",
                    type: "trigger",
                },
            ],
            ["extract"]
        );

        const report = built(
            "report",
            [{ config: {}, key: "publish", type: "task" }],
            ["publish"]
        );

        expect(() => {
            validateRegistry(compileDags([etl, report]));
        }).not.toThrow();
    });

    it("names every node that has no implementation", () => {
        const etl = built(
            "etl",
            [
                { config: {}, key: "extract", type: "task" },
                { config: {}, key: "load", type: "task" },
            ],
            ["extract"]
        );

        expect(() => {
            validateRegistry(compileDags({ etl }));
        }).toThrow(/DAG "etl": node "load" has no implementation/u);
    });

    it("requires a predicate for a sensor and a duration for a delay", () => {
        const etl = built("etl", [
            { config: { role: "waiter" }, key: "wait", type: "sensor" },
            { config: { role: "waiter" }, key: "settle", type: "delay" },
        ]);

        expect(() => {
            validateRegistry(compileDags([etl]));
        }).toThrow(/sensor without a predicate[\s\S]*delay without/u);
    });

    it("rejects a trigger that targets an unregistered DAG", () => {
        const etl = built("etl", [
            {
                config: { dagId: "ghost", role: "compute" },
                key: "notify",
                type: "trigger",
            },
        ]);

        expect(() => {
            validateRegistry(compileDags([etl]));
        }).toThrow(/triggers unknown DAG "ghost"/u);
    });

    it("rejects roles, trigger rules, and retries outside the DB enums", () => {
        const etl = built(
            "etl",
            [
                {
                    config: { retries: 1.5, role: "worker" },
                    key: "a",
                    type: "task",
                },
                {
                    config: { triggerRule: "all_good" },
                    key: "b",
                    type: "task",
                },
            ],
            ["a", "b"]
        );

        expect(() => {
            validateRegistry(compileDags([etl]));
        }).toThrow(
            /node "a" has role "worker"[\s\S]*node "a" has retries 1\.5[\s\S]*node "b" has trigger rule "all_good"/u
        );
    });

    it("accepts a builder declaration and its metadata", () => {
        const source = dag("etl", {
            description: "One node",
            schedule: { cron: "0 * * * *" },
        }).parse`${task("run", { run: () => 1 })}`;

        const registry = compileDags({ etl: source });

        expect(registry.list[0]?.built.spec).toStrictEqual(source.spec());
        expect(registry.list[0]?.description).toBe("One node");
        expect(registry.list[0]?.schedule).toStrictEqual({ cron: "0 * * * *" });
        expect(() => {
            validateRegistry(registry);
        }).not.toThrow();
    });
});
