# Playground

A Badag starter Worker. It contains DAG definitions, a Worker entrypoint, and config; the runtime, API, and persistence come from `@badag/runtime`, and the private dashboard is bundled into `@badag/vite` and served as static assets from the Worker.

## Layout

```
src/
  index.ts       # export the runtime DOs; default-export runtime({ dags })
  dags/
    index.ts     # barrel of DAG builders
    daily-pricing.ts
    ...
cloudflare.config.ts  # badagWorker(): D1 + DO export, static assets routing
vite.config.ts        # badag() + cloudflare()
```

`src/index.ts` is intentionally the only runtime code in this package:

```ts
import { runtime } from "@badag/runtime";

import * as dags from "./dags";

export * from "@badag/runtime/exports";

export default runtime({ dags });
```

## Run

```sh
pnpm install
cp .env.example .dev.vars
pnpm run dev
```

Set `BADAG_SETUP_KEY` to a one-time setup code and `BETTER_AUTH_SECRET` to at least 32 random characters (`openssl rand -base64 32`). For deployment, set both as Worker secrets with your deploy tool.

`pnpm run dev` builds `@badag/vite` and its workspace dependencies and starts `cf dev`. `badag()` from `@badag/vite` applies the main D1 migrations shipped by `@badag/runtime` to the fixed local zero-UUID database on dev startup; the runtime also auto-migrates any pending main migration before database work, including the setup submit on a fresh production D1. The Durable Object SQLite migrations run inside each run's DO. Open <http://localhost:5173> for the dashboard; the API stays under `/api` (oRPC for typed clients, REST/OpenAPI for everything else) and `/api/*` runs the Worker before static assets are matched. Client routes outside `/api` fall back to the dashboard's `index.html`.

Open <http://localhost:5173/auth/setup> to create the first administrator with the setup key, email, and password from `.dev.vars`. Setup redirects to <http://localhost:5173/auth/login>; after signing in, the dashboard and API are available until you sign out.

To iterate on the dashboard with its own Vite HMR server instead, run the host with `cf dev` and in another terminal run `pnpm --filter @badag/dashboard dev` (port 5174, proxying `/api` to port 5173). The dashboard owns the root route paths; `/api/*` goes to the Worker.

## API

Authentication endpoints are public: `GET /api/auth/status`, `POST /api/auth/setup`, `POST /api/auth/sign-in/email`, `POST /api/auth/sign-out`, and `GET /api/auth/get-session`. All data routes below and the `/api/runs/{id}/events` WebSocket require a signed-in session cookie; sign in through the dashboard or with a cookie jar:

```sh
curl -c cookies.txt -X POST http://localhost:5173/api/auth/sign-in/email \
  -H 'content-type: application/json' \
  -H 'origin: http://localhost:5173' \
  -d '{"email":"admin@example.com","password":"test-password-123"}'
curl -b cookies.txt http://localhost:5173/api/dags
```

`/api/docs` and `/api/openapi.json` stay public.

| RPC procedure | REST endpoint | Input |
| --- | --- | --- |
| `dags.list` | `GET /api/dags` | none |
| `dags.get` | `GET /api/dags/{key}` | `{ key }` |
| `runs.create` | `POST /api/dags/{key}/runs` | `{ input? }` |
| `schedules.create` | `POST /api/dags/{key}/schedules` | `{ cron, timezone?, input? }` |
| `schedules.list` | `GET /api/schedules` | `{ dagKey? }` |
| `schedules.delete` | `DELETE /api/schedules/{id}` | `{ id }` |
| `runs.list` | `GET /api/runs` | `{ dagKey?, limit?, offset? }` |
| `runs.get` | `GET /api/runs/{id}` | `{ id, after? }` |
| `runs.cancel` | `POST /api/runs/{id}/cancel` | `{ id }` |

- Scalar reference: <http://localhost:5173/api/docs>
- OpenAPI document: <http://localhost:5173/api/openapi.json>
- Auth pages: `/auth/setup` and `/auth/login`

The typed contract (and a `RuntimeClient` type) is exported from `@badag/runtime/contract`.

```ts
import type { RuntimeClient } from "@badag/runtime/contract";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";

const client: RuntimeClient = createORPCClient(
    new RPCLink({ origin: "http://localhost:5173", url: "/api" })
);

const dags = await client.dags.list();
const { run, workflow } = await client.runs.create({
    key: "daily-pricing",
});
```

`runs.create` returns `{ run, workflow }`; `workflow` is the per-run snapshot (run, nodes, events). Runs start immediately.

Create recurring schedules with cron expressions through the API or dashboard:

```sh
curl -X POST http://localhost:5173/api/dags/daily-pricing/schedules \
  -H 'content-type: application/json' \
  -d '{"cron":"0 9 * * *","timezone":"Asia/Jakarta","input":{"region":"us"}}'
```

## DAGs

Each module in `src/dags/` exports one DAG builder from `@badag/sdk`, written as `dag(key, meta).parse` with bitshift notation. `src/dags/index.ts` is a bare re-export barrel, because the builder carries its own metadata. `runtime({ dags })` compiles and validates every DAG at module load: duplicate keys, graph findings, and nodes the runtime could not execute all fail startup.

Sample DAGs cover sensors, delays, branches, short-circuit gates, fan-out/fan-in, trigger rules, retries, and cross-DAG triggers. They are compiled with `@badag/sdk`.

`src/dags/ledger-settlement.ts` is the full-capability tour: DAG metadata (`description` and `defaultInput`), all six presets, async callbacks and `ctx.log`, custom node config plus retries, a Standard Schema output, both trigger modes (`waitForCompletion: false` and `true`), every trigger rule, multi-select and empty-selection branches, and `>>` / `<<` / group notation. Run `ledger-settlement` to watch it settle in a few seconds; child runs are created for `feature-rollout` and `nightly-reports`.

The DAG set is fixed at compile time. A DAG's implementations are JavaScript in this Worker's bundle, so adding or changing a DAG requires a deploy; D1 stores the spec and revision, not executable code.

## Worker configuration

`badagWorker()` from `@badag/runtime/config` owns:

- `MAIN_DB`: auto-provisioned in production; fixed zero-UUID id locally.
- `BADAG_SETUP_KEY`, `BETTER_AUTH_SECRET`: Worker secrets, read locally from `.dev.vars` (see `.env.example`).
- `WorkflowOrchestrator`: the SQLite Durable Object export.
- `Scheduler`: the cron scheduler Durable Object export.

The playground config adds the host-owned static assets routing: `runWorkerFirst: ["/api/*"]` and `notFoundHandling: "single-page-application"`. `badag()` from `@badag/vite` applies `@badag/runtime`'s main D1 migrations on dev startup, serves the prebuilt dashboard assets with SPA fallback in dev, and emits those assets into the client asset output on build. The runtime also auto-migrates `MAIN_DB` before each runtime entrypoint touches it, matching `d1_migrations` bookkeeping with `cf d1 migrations apply`.

Do not share modules between `cloudflare.config.ts` and the Worker runtime. The Cloudflare Vite plugin adds every module imported by the config file to `server.fs.deny`; a runtime module imported by both fails to load in dev. The runtime keeps its config constants local to `src/config.ts` for this reason.

## Storage

- Main D1 catalog: DAGs, revisions, tasks/edges, run index, Better Auth users/sessions/accounts/verification/rate limits.
- Per-run DO SQLite: one run, node snapshot, edges, attempts, event log.

A run row is created in D1 first; the DO named `run-<id>` owns execution. The two databases share the run id, not a foreign key.
