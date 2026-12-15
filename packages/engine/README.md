# @badag/engine

Installable, headless DAG engine for Cloudflare Workers: Durable Object orchestration, D1 catalog, and a contract-first oRPC API.

The host Worker remains the deployment unit. The engine supplies its handler, Durable Object exports, config helper, and RPC contract. It does not ship a dashboard or serve static assets.

## Host integration

```ts
// src/index.ts
import { engine } from "@badag/engine";

import * as dags from "./dags";

export * from "@badag/engine/exports";

export default engine({ dags });
```

```ts
// src/dags/daily-pricing.ts
import { dag, sensor, task } from "@badag/sdk";

const vendorDrop = sensor("vendor-drop", {
    predicate: () => true,
    pollIntervalMs: 60_000,
});
const publish = task("publish", { run: () => "published" });

export const dailyPricing = dag("daily-pricing", {
    description: "Price the daily vendor drop.",
}).parse`${vendorDrop} >> ${publish}`;
```

```ts
// src/dags/index.ts
export { dailyPricing } from "./daily-pricing";
```

The barrel is a plain re-export: a DAG file exports the builder itself, and its metadata travels on that builder.

```ts
// cloudflare.config.ts
import { badagWorker } from "@badag/engine/config";
import { defineConfig } from "cf/config";

import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig(({ mode }) => ({
    worker: badagWorker({ name: "my-worker", entrypoint, mode }),
}));
```

## Agent contract

- Entry `.` exports `engine()`, `EngineHandler`, `EngineOptions`, and `EngineEnv`. The DAG API (`dag`, `compileDags`, presets, builder types) lives in `@badag/sdk`.
- Entry `./contract` exports the oRPC contract and response types for typed clients.
- Entry `./exports` is a pure barrel of Durable Object classes. The host must re-export it with `export *` and the config helper must declare each export.
- Entry `./config` is the Node-side Worker config helper. Keep it free of Worker runtime imports. It declares `cf` as an optional peer dependency.
- No UI entry, assets binding, or Vite plugin. Hosts own their static assets and frontend.

Durable Object export keys are namespace identities. `WorkflowOrchestrator` is frozen; renaming it requires a Cloudflare DO rename/tombstone migration.

## DAG registry

`engine({ dags })` accepts a module namespace, an array, or a single DAG builder from `@badag/sdk`. Each exported value is a builder carrying its own metadata; there is no separate registration wrapper. It compiles every DAG once, runs the SDK's `check()`, rejects duplicate keys and findings, then proves the registry can actually run, and installs it in the isolate.

The runnability pass runs before the first request and throws with every problem it found:

- A `task`, `branch`, or `shortCircuit` node with no implementation.
- A `sensor` with no predicate; a `delay` without a finite, non-negative `durationMs`.
- A `trigger` without a `dagId`, or one naming a DAG this Worker does not register.
- A `role`, `triggerRule`, or `retries` value outside the runtime's enums.

A DAG that fails these is unrunnable regardless of its graph, so failing startup beats discovering it as a failed node mid-run.

The registry is a `Symbol.for("badag.dag-registry")` slot on `globalThis`, owned by `@badag/sdk`. The statically exported Durable Object reads it lazily, so `engine({ dags })` must run in the Worker entrypoint before any request or alarm.

DAG implementations are functions in the Worker bundle, so the set of DAGs is fixed at compile time; D1 stores specs and revisions, not code. Adding a DAG requires a deploy.

## Runtime

- `WorkflowOrchestrator`: one SQLite Durable Object per run. `start()` is idempotent; `alarm()` advances the graph and schedules the next wake-up; `status()` returns run, nodes, and events; `cancel()` cancels non-terminal nodes.
- Main D1: `dags`, `dag_revisions`, `dag_tasks`, `dag_edges`, `dag_runs`.
- DO SQLite: `workflow_runs`, `workflow_nodes`, `workflow_edges`, `workflow_attempts`, `workflow_events`.
- Routing: a router selects labels; an edge is active when unlabeled or its label is selected; trigger rules decide over route-active incoming edges.
- Sensors, delays, and child-trigger waits persist `wake_at` and resume on alarms, so they survive isolate eviction.

`ctx.exports` is used for same-Worker DO access; `badagWorker()` declares `enable_ctx_exports` only when the host compatibility date predates its default.

## API

The contract lives in `@badag/engine/contract` and is served two ways under `/api`: RPC for typed clients and REST/OpenAPI for everything else. Both share the same procedures, input schemas, output schemas, and typed errors. This is oRPC v2 (`2.0.0-beta.55`), whose RPC and error wire formats differ from v1: upgrade server and clients together.

### RPC

- `dags.list`
- `dags.get({ key })`
- `runs.create({ key, input? })`
- `runs.list({ dagKey?, limit?, offset? })`
- `runs.get({ id, after? })`
- `runs.cancel({ id })`

```ts
import type { EngineClient } from "@badag/engine/contract";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";

const client: EngineClient = createORPCClient(
    new RPCLink({ origin: "https://example.com", url: "/api" })
);

const dags = await client.dags.list();
```

RPC calls use the oRPC protocol (POST). Dates and other native values return as native types. Unknown DAGs and runs raise typed `NOT_FOUND` errors; a run that fails to start raises `INTERNAL_SERVER_ERROR` with `{ runId }`.

### REST, OpenAPI, and Scalar

| Method | Path                    | Procedure     |
| ------ | ----------------------- | ------------- |
| `GET`  | `/api/dags`             | `dags.list`   |
| `GET`  | `/api/dags/{key}`       | `dags.get`    |
| `POST` | `/api/dags/{key}/runs`  | `runs.create` |
| `GET`  | `/api/runs`             | `runs.list`   |
| `GET`  | `/api/runs/{id}`        | `runs.get`    |
| `POST` | `/api/runs/{id}/cancel` | `runs.cancel` |

- Scalar reference: `/api/docs`
- OpenAPI 3.2 document: `/api/openapi.json`

REST responses use JSON with ISO date strings. Path parameters are coerced to the contract's types, so `runs.get` still receives a number. The OpenAPI document is generated from the ArkType schemas; the Scalar UI loads from jsDelivr. It declares one server, `/api`, so generated clients and Scalar "Try it" target the mounted prefix.

`runs.list` accepts `limit` (1–200, default 50) and `offset`; `runs.get` accepts `after` to return only events with a larger id. A finished run's `output` is an object of node outputs keyed by node key; a child trigger reads it from the child run.

### Event stream

`GET /api/runs/{id}/events` upgrades to a WebSocket served by that run's orchestrator object. The protocol is in `@badag/engine/stream/protocol`:

| Frame | Payload | When |
| --- | --- | --- |
| `snapshot` | `{ nodes, run }`, no event history | First frame on every connection |
| `event` | one `workflow_events` row | Replay, then live as each row is written |
| `pong` | none | In reply to any client message |

- Reconnect is safe. Accepting the socket and replaying the durable log happen under the object's single-writer lock, the same lock every publish takes, so each event is delivered exactly once: in the replay or live, never both and never neither. A reconnecting client ends up with exactly the events `runs.get` returns.
- Events are the same rows `runs.get` exposes: `run-started`, `node-started`, `node-log`, `node-succeeded`, `node-failed`, `node-skipped`, `node-waiting`, `route-selected`, and the `run-*` terminals.
- Dates travel as ISO strings, like the REST responses.
- Sockets are hibernatable and tagged, so an idle run costs no memory while subscribers stay connected. A failed send closes that socket; the client reconnects.
- A `delay`, `sensor` wait, or child-trigger wait emits nothing between `node-waiting` and its wake-up, so a quiet socket is not a stalled run.

`ctx.log(message, data?)` is available to every node implementation and writes one `node-log` event. Lines are buffered while the node runs and flushed before its terminal event, so the stream shows a task's output last. A `message` key in `data` cannot override the first argument.

## Build

```sh
pnpm run build  # vp pack -> dist/
```

`vp pack` uses `loader: { ".sql": "text" }` so the packed library contains its migration SQL and consumers need no SQL plugin.

`vp pack` emits one `.d.ts` per entry. The declaration build runs `tsrs`, the repo's compiler, through tsdown's native generator because TypeScript 7 no longer ships the compiler API the default generator needs. Engine's public types reference `@badag/sdk`, a runtime dependency, so its declarations stay external; `@badag/core` is bundled for runtime and excluded from the declaration graph.

`pnpm publish` (or `npm publish`) runs `prepack`, which builds the library. `publishConfig.access` is `public` for the scoped name.

## Not yet implemented

Scheduler Durable Object, recurring cron schedules, one-off `runAt`, attempt history in the snapshot, runtime D1 migration ownership, and auth. Run `input` is stored and exposed on the run record, but node callbacks do not receive it (ADR 0016). The current API supports immediate runs, cancel, DAG listing, run listing, and node/event inspection.
