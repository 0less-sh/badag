import { constants } from "@badag/engine/db/orchestrator";
import { getDoStub, handlers } from "@cffn/cffn";
import { type } from "arktype";
import { createFactory } from "hono/factory";
import { HTTPException } from "hono/http-exception";

import type { Env } from "./env.ts";
import { Orchestrator } from "./orchestrator.ts";

const ORCHESTRATOR_NAME = "orchestrator";

const dagRunIdSchema = type({ dagRunId: "string.integer.parse" });

const createTaskRequestSchema = type({
    dagRunId: "number.integer",
    taskKey: type("string")
        .atLeastLength(1)
        .atMostLength(constants.TASK_KEY_MAX_LENGTH),
    "input?": "Record<string, unknown>",
});

const updateTaskStatusRequestSchema = type({
    id: "number.integer",
    status: type.enumerated(...constants.LIST_TASK_EXECUTION_STATUS),
});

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

const orchestrator = (env: Env) =>
    getDoStub(Orchestrator, env.ORCHESTRATOR, ORCHESTRATOR_NAME);

app.get(
    "/tasks",
    factory.defineHandler({ query: parse(dagRunIdSchema) })(
        async (c, { query }) =>
            await orchestrator(c.env).listTasks(query.dagRunId)
    )
);

app.post(
    "/tasks",
    factory.defineHandler({ json: parse(createTaskRequestSchema) })(
        async (c, { json }) => {
            c.status(201);

            return await orchestrator(c.env).createTask(json);
        }
    )
);

app.post(
    "/tasks/status",
    factory.defineHandler({ json: parse(updateTaskStatusRequestSchema) })(
        async (c, { json }) => await orchestrator(c.env).updateTaskStatus(json)
    )
);

app.all("/tasks", (c) => c.text("Method Not Allowed", 405));

app.all("/tasks/status", (c) => c.text("Method Not Allowed", 405));

app.notFound((c) => c.json({ error: "Not found" }, 404));

export default handlers<Env>({
    fetch: (request, env, ctx) => app.fetch(request, env, ctx),
});
