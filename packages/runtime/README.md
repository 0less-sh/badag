# @badag/runtime

Headless DAG runtime for Cloudflare Workers: Durable Object orchestration, D1 catalog, Better Auth session layer, and a contract-first oRPC API with REST/OpenAPI and Scalar docs. The host Worker remains the deployment unit; the runtime supplies its handler, Durable Object exports, config helper, and RPC contract.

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

## Authentication

Better Auth backs email/password sessions stored in `MAIN_DB`. The runtime declares two Worker secrets through `badagWorker()`:

- `BADAG_SETUP_KEY`: one-time key that authorizes first-run setup. The setup form asks for it alongside the administrator email and password.
- `BETTER_AUTH_SECRET`: signing secret for sessions (minimum 32 characters). Generate one with `openssl rand -base64 32`.

Set them locally in `.dev.vars` (or `.env`) and in production with your deployment tool. Without `BETTER_AUTH_SECRET`, auth endpoints return `503` with a configuration error; without `BADAG_SETUP_KEY`, status reports `setupConfigured: false` and setup refuses submissions.

Runtime auto-migration ensures every bundled main migration is applied before any runtime database work. Setup runs the same check before creating the first account, so a fresh production D1 database initializes on setup submit without an external migration step. Re-running migrations is idempotent and shares `d1_migrations` bookkeeping with `cf d1 migrations apply`.

- `GET /api/auth/status`: public. Returns `{ setupConfigured, setupRequired, user }`.
- `POST /api/auth/setup`: accepts `{ setupKey, email, password }` while no user exists. Creates the administrator account with role `admin`, creates no session, and returns the user. Rejects with `401` for a wrong key, `409` once setup is complete, and `503` when setup or auth configuration is missing.
- `POST /api/auth/sign-in/email`, `POST /api/auth/sign-out`, `GET /api/auth/get-session`, and `GET /api/auth/ok` are served by Better Auth. Public sign-up and administrator endpoints are blocked.
- All other `/api/*` data routes and `/api/runs/{id}/events` WebSocket upgrades require a valid session. WebSocket upgrades also require a same-origin `Origin` when present.
- `/api/docs` and `/api/openapi.json` remain public.

The dashboard serves `/auth/setup` and `/auth/login`, funnels all routes to setup until the first account exists, then to login, and adds a sign-out control in the sidebar.

## API

- Entry points:
  - `.` — `runtime()`, `RuntimeHandler`, `RuntimeOptions`, `RuntimeEnv`, `AuthStatus`, `AuthUser`, `AuthSession`.
  - `./contract` — oRPC contract and `RuntimeClient`.
  - `./exports` — Durable Object classes, re-exported by the host.
  - `./config` — `badagWorker()`.
  - `./cron` — cron expression and IANA timezone validators.
  - `./db/main` and `./db/main/migrations/migrations` — main D1 schema and bundled migrations for `cf d1 migrations apply`.
  - `./db/orchestrator` and `./db/orchestrator/migrations/migrations` — per-run DO schema and migrations.
  - `./stream/protocol` — WebSocket frame definitions.
- RPC procedures: `dags.list`, `dags.get`, `runs.create`, `runs.list`, `runs.get`, `runs.cancel`, `schedules.create`, `schedules.list`, `schedules.delete`.
- REST endpoints: `GET /api/dags`, `GET /api/dags/{key}`, `POST /api/dags/{key}/runs`, `GET /api/runs`, `GET /api/runs/{id}`, `POST /api/runs/{id}/cancel`, `POST /api/dags/{key}/schedules`, `GET /api/schedules`, `DELETE /api/schedules/{id}`.
- `schedules.create` accepts `cron`, optional `timezone` (default `UTC`), and optional `input`. Cron validation uses five-field expressions and IANA timezones. The `Scheduler` Durable Object owns a single alarm and starts one run per occurrence with an idempotent run key.
- Docs: Scalar at `/api/docs`; OpenAPI 3.2 at `/api/openapi.json`. Both are public.
- Events: `GET /api/runs/{id}/events` is a WebSocket stream with `snapshot`, `event`, and `pong` frames.
- `WorkflowOrchestrator` is the per-run SQLite Durable Object; node callbacks can call `ctx.log(message, data?)`. A run pins the DAG revision it was created with; changing that DAG's revision in a deploy fails in-flight runs of the old revision.
- `Scheduler` is the singleton SQLite Durable Object that manages cron schedules.

## Contributing

Open an issue or pull request at [get-badag/badag](https://github.com/get-badag/badag). Run `vp install`, `vp check`, and `vp test run` before submitting changes.

## License

Apache-2.0. See [LICENSE](../../LICENSE).
