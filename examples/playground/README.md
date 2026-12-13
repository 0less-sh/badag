# Playground

Cloudflare Workers playground built with the [`cf` CLI](https://developers.cloudflare.com/cf/), using [`@cffn/cffn`](https://www.npmjs.com/package/@cffn/cffn) for the Durable Object and Worker entrypoints.

## Durable Object orchestration

`src/orchestrator.ts` defines `Orchestrator` with `defineDurableObject` from `@cffn/cffn` instead of a hand-written `DurableObject` subclass:

- `vars` is a factory returning the Drizzle database handle over `state.storage`, because that handle is not structured-cloneable.
- `init` applies the migrations from `@badag/engine/db/orchestrator/migrations` inside `blockConcurrencyWhile` before any RPC method runs.
- `methods` exposes `listTasks`, `createTask`, and `updateTaskStatus` as typed RPC handlers. `ctx` is injected by the compiled class, so callers only pass data.

`@badag/engine/db/orchestrator` supplies the Drizzle schema and `@badag/engine/db/orchestrator/migrations` supplies the journal and SQL.

`src/index.ts` re-exports `Orchestrator` for the binding and `src/worker.ts` as the default export. `src/worker.ts` builds a Hono v5 app with `createFactory` and `defineHandler`: arktype validates the query and JSON body, and the validated values reach the handler as typed arguments. It then calls the Durable Object over RPC with `getDoStub` (one named instance, `idFromName("orchestrator")`).

`vite.config.ts` maps Drizzle's `.sql` migration imports to modules exporting the SQL text, since Vite would otherwise emit them as asset URLs.

## Routes

| Route               | Method | Description                        |
| ------------------- | ------ | ---------------------------------- |
| `/tasks?dagRunId=1` | `GET`  | List task executions for a DAG run |
| `/tasks`            | `POST` | Create a task execution            |
| `/tasks/status`     | `POST` | Update a task execution's status   |

`POST /tasks`:

```json
{ "dagRunId": 1, "taskKey": "extract", "input": { "region": "us" } }
```

`POST /tasks/status`:

```json
{ "id": 1, "status": "running" }
```

Statuses are the orchestrator database lifecycle values (`pending`, `queued`, `running`, `succeeded`, `failed`, `skipped`, `cancelled`).

## Run

```sh
cd examples/playground
pnpm run dev
```

Then:

```sh
curl -X POST "http://localhost:5173/tasks" \
  -H 'content-type: application/json' \
  -d '{"dagRunId":1,"taskKey":"extract","input":{"region":"us"}}'
curl "http://localhost:5173/tasks?dagRunId=1"
curl -X POST "http://localhost:5173/tasks/status" \
  -H 'content-type: application/json' \
  -d '{"id":1,"status":"running"}'
```
