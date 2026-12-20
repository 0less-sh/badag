# @badag/runtime

Headless DAG runtime for Cloudflare Workers: Durable Object orchestration, D1 catalog, and a contract-first oRPC API with REST/OpenAPI and Scalar docs. The host Worker remains the deployment unit; the runtime supplies its handler, Durable Object exports, config helper, and RPC contract.

## Installation

| Package manager | Command |
| --- | --- |
| vp | `vp add @badag/runtime` |
| npm | `npm install @badag/runtime` |
| pnpm | `pnpm add @badag/runtime` |
| yarn | `yarn add @badag/runtime` |
| bun | `bun add @badag/runtime` |

## Usage

Export DAG builders from `@badag/sdk` through `src/dags/index.ts`, then wire the Worker entrypoint and config helper:

```ts
// src/index.ts
import { runtime } from "@badag/runtime";
import * as dags from "./dags";

export * from "@badag/runtime/exports";
export default runtime({ dags });
```

```ts
// cloudflare.config.ts
import { badagWorker } from "@badag/runtime/config";
import { defineConfig } from "cf/config";

import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig(({ mode }) => ({
    worker: badagWorker({ name: "my-worker", entrypoint, mode }),
}));
```

The runtime compiles every registered DAG once, checks duplicate keys and graph findings, and rejects DAGs that cannot run before serving the first request.

## API

- Entry points:
  - `.` — `runtime()`, `RuntimeHandler`, `RuntimeOptions`, `RuntimeEnv`.
  - `./contract` — oRPC contract and `RuntimeClient`.
  - `./exports` — Durable Object classes, re-exported by the host.
  - `./config` — `badagWorker()`.
  - `./stream/protocol` — WebSocket frame definitions.
- RPC procedures: `dags.list`, `dags.get`, `runs.create`, `runs.list`, `runs.get`, `runs.cancel`, `schedules.create`, `schedules.list`, `schedules.delete`.
- REST endpoints: `GET /api/dags`, `GET /api/dags/{key}`, `POST /api/dags/{key}/runs`, `GET /api/runs`, `GET /api/runs/{id}`, `POST /api/runs/{id}/cancel`, `POST /api/dags/{key}/schedules`, `GET /api/schedules`, `DELETE /api/schedules/{id}`.
- `schedules.create` accepts `cron`, optional `timezone` (default `UTC`), and optional `input`. Cron validation uses five-field expressions and IANA timezones. The `Scheduler` Durable Object owns a single alarm and starts one run per occurrence with an idempotent run key.
- Docs: Scalar at `/api/docs`; OpenAPI 3.2 at `/api/openapi.json`.
- Events: `GET /api/runs/{id}/events` is a WebSocket stream with `snapshot`, `event`, and `pong` frames.
- `WorkflowOrchestrator` is the per-run SQLite Durable Object; node callbacks can call `ctx.log(message, data?)`.
- `Scheduler` is the singleton SQLite Durable Object that manages cron schedules.

## Contributing

Open an issue or pull request at [get-badag/badag](https://github.com/get-badag/badag). Run `vp install`, `vp check`, and `vp test run` before submitting changes.

## License

Apache-2.0. See [LICENSE](../../LICENSE).
