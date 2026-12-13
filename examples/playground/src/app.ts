import { constants as mainConstants } from "@badag/engine/db/main";
import { getDoStub, handlers } from "@cffn/cffn";
import { type } from "arktype";
import { createFactory } from "hono/factory";
import { HTTPException } from "hono/http-exception";

import { dags, getDag } from "./dags/index.ts";
import type { Env } from "./env.ts";
import {
    createRun,
    findRun,
    finishRunRecord,
    listRuns,
    mainDb,
    registerDag,
} from "./workflow/catalog.ts";
import { WorkflowOrchestrator, runName } from "./workflow/orchestrator.ts";

const createRunRequestSchema = type({
    dagKey: type("string")
        .atLeastLength(1)
        .atMostLength(mainConstants.DAG_NAME_MAX_LENGTH),
    "input?": "Record<string, unknown>",
});

const listRunsQuerySchema = type({
    "dagKey?": "string",
});

const runParamsSchema = type({ id: "string.integer.parse" });

const dagParamsSchema = type({ key: "string" });

// oxlint-disable anti-slop/no-unknown-parameters -- Validators receive raw request values.
// `defineHandler` passes a validation function's return value to the handler,
// so the parsed arktype value is typed without a cast. Throwing keeps the
// `{ error }` body and lets Hono turn the status into a Response.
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

const factory = createFactory<{ Bindings: Env }>();
const app = factory.createApp();

app.get("/dags", (c) =>
    c.json(
        dags.map(({ key, description, spec, findings }) => ({
            key,
            description,
            revision: spec.revision,
            nodes: spec.nodes.length,
            edges: spec.edges.length,
            findings,
        }))
    )
);

app.get(
    "/dags/:key",
    factory.defineHandler({ param: parse(dagParamsSchema) })((c, { param }) => {
        const dag = dags.find((entry) => entry.key === param.key);

        if (dag === undefined) {
            return c.json({ error: "Not found" }, 404);
        }

        return c.json(dag);
    })
);

app.post(
    "/workflows",
    factory.defineHandler({ json: parse(createRunRequestSchema) })(
        async (c, { json }) => {
            const entry = getDag(json.dagKey);

            if (entry === undefined) {
                return c.json({ error: `Unknown DAG "${json.dagKey}"` }, 404);
            }

            const db = mainDb(c.env);
            const revision = await registerDag(db, entry);

            const run = await createRun(db, {
                dagId: revision.dagId,
                input: json.input ?? null,
                revisionId: revision.revisionId,
            });

            const stub = getDoStub(
                WorkflowOrchestrator,
                c.executionCtx.exports.WorkflowOrchestrator,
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

            const snapshot = await stub.status();

            c.status(201);

            return c.json(snapshot ?? { id: run.id, status: run.status });
        }
    )
);

app.get(
    "/workflows",
    factory.defineHandler({ query: parse(listRunsQuerySchema) })(
        async (c, { query }) => {
            const db = mainDb(c.env);

            return c.json(await listRuns(db, query.dagKey));
        }
    )
);

app.get(
    "/workflows/:id",
    factory.defineHandler({ param: parse(runParamsSchema) })(
        async (c, { param }) => {
            const db = mainDb(c.env);
            const run = await findRun(db, param.id);

            if (run === undefined) {
                return c.json({ error: "Not found" }, 404);
            }

            const stub = getDoStub(
                WorkflowOrchestrator,
                c.executionCtx.exports.WorkflowOrchestrator,
                runName(run.id)
            );

            const workflow = await stub.status();

            return c.json({ run, workflow });
        }
    )
);

app.post(
    "/workflows/:id/cancel",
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
                c.executionCtx.exports.WorkflowOrchestrator,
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

export default handlers<Env>({
    fetch: (request, env, ctx) => app.fetch(request, env, ctx),
});
