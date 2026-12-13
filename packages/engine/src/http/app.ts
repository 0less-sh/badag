import { getDoStub } from "@cffn/cffn";
import { type } from "arktype";
import type { Hono } from "hono";
import { createFactory } from "hono/factory";
import { HTTPException } from "hono/http-exception";

import { constants as mainConstants } from "../db/main/index.ts";
import type { EngineEnv } from "../env.ts";
import { getRegistry } from "../registry/index.ts";
import {
    createRun,
    findRun,
    finishRunRecord,
    listRuns,
    mainDb,
    registerDag,
} from "../runtime/catalog.ts";
import { workflowNamespace } from "../runtime/namespace.ts";
import { runName, WorkflowOrchestrator } from "../runtime/orchestrator.ts";

const createRunRequestSchema = type({
    "input?": "Record<string, unknown>",
});

const listRunsQuerySchema = type({
    "dagKey?": "string",
});

const runParamsSchema = type({ id: "string.integer.parse" });

const dagParamsSchema = type({ key: "string" });

// oxlint-disable anti-slop/no-unknown-parameters -- Validators receive raw request values.
const parse =
    <Parsed>(schema: (value: unknown) => Parsed | type.errors) =>
    (value: unknown): Parsed => {
        const parsed = schema(value);

        if (parsed instanceof type.errors) {
            throw new HTTPException(400, {
                res: Response.json({ error: parsed.summary }, { status: 400 }),
            });
        }

        return parsed;
    };
// oxlint-enable anti-slop/no-unknown-parameters

/** Build the engine's JSON API. Mounted under `/api` by the handler. */
export function createApiApp(): Hono<{ Bindings: EngineEnv }> {
    const factory = createFactory<{ Bindings: EngineEnv }>();
    const app = factory.createApp();

    app.get("/api/dags", (c) => {
        const registry = getRegistry();

        return c.json(
            registry.list.map(
                ({ key, description, schedule, built, findings }) => ({
                    description,
                    edges: built.spec.edges.length,
                    findings,
                    key,
                    nodes: built.spec.nodes.length,
                    revision: built.spec.revision,
                    schedule,
                })
            )
        );
    });

    app.get(
        "/api/dags/:key",
        factory.defineHandler({ param: parse(dagParamsSchema) })(
            (c, { param }) => {
                const entry = getRegistry().byKey.get(param.key);

                if (entry === undefined) {
                    return c.json({ error: "Not found" }, 404);
                }

                return c.json({
                    description: entry.description,
                    findings: entry.findings,
                    key: entry.key,
                    schedule: entry.schedule,
                    spec: entry.built.spec,
                });
            }
        )
    );

    app.post(
        "/api/dags/:key/runs",
        factory.defineHandler({
            json: parse(createRunRequestSchema),
            param: parse(dagParamsSchema),
        })(async (c, { json, param }) => {
            const entry = getRegistry().byKey.get(param.key);

            if (entry === undefined) {
                return c.json({ error: `Unknown DAG "${param.key}"` }, 404);
            }

            const db = mainDb(c.env);
            const revision = await registerDag(db, entry);

            const run = await createRun(db, {
                dagId: revision.dagId,
                input: json.input ?? entry.defaultInput ?? null,
                revisionId: revision.revisionId,
            });

            const stub = getDoStub(
                WorkflowOrchestrator,
                workflowNamespace(c.executionCtx),
                runName(run.id)
            );

            try {
                await stub.start(run.id);
            } catch (error) {
                const message =
                    error instanceof Error ? error.message : String(error);

                await finishRunRecord(db, run.id, "failed", message);

                return c.json({ error: message, id: run.id }, 500);
            }

            const workflow = await stub.status();

            c.status(201);

            return c.json({
                run: (await findRun(db, run.id)) ?? run,
                workflow,
            });
        })
    );

    app.get(
        "/api/runs",
        factory.defineHandler({ query: parse(listRunsQuerySchema) })(
            async (c, { query }) => {
                const db = mainDb(c.env);

                return c.json(await listRuns(db, query.dagKey));
            }
        )
    );

    app.get(
        "/api/runs/:id",
        factory.defineHandler({ param: parse(runParamsSchema) })(
            async (c, { param }) => {
                const db = mainDb(c.env);
                const run = await findRun(db, param.id);

                if (run === undefined) {
                    return c.json({ error: "Not found" }, 404);
                }

                const stub = getDoStub(
                    WorkflowOrchestrator,
                    workflowNamespace(c.executionCtx),
                    runName(run.id)
                );

                return c.json({ run, workflow: await stub.status() });
            }
        )
    );

    app.post(
        "/api/runs/:id/cancel",
        factory.defineHandler({ param: parse(runParamsSchema) })(
            async (c, { param }) => {
                const db = mainDb(c.env);
                const run = await findRun(db, param.id);

                if (run === undefined) {
                    return c.json({ error: "Not found" }, 404);
                }

                if (run.status !== mainConstants.ENUM_DAG_RUN_STATUS.Running) {
                    return c.json({ run, workflow: null });
                }

                const stub = getDoStub(
                    WorkflowOrchestrator,
                    workflowNamespace(c.executionCtx),
                    runName(run.id)
                );

                const workflow = await stub.cancel();

                if (workflow === null) {
                    await finishRunRecord(db, run.id, "cancelled", null);
                }

                return c.json({
                    run: await findRun(db, run.id),
                    workflow,
                });
            }
        )
    );

    app.notFound((c) => c.json({ error: "Not found" }, 404));

    return app;
}
