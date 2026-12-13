# Playground

A Badag starter Worker. It contains DAG definitions, a Worker entrypoint, and two configuration files; the engine, runtime, API, persistence, and UI come from `@badag/engine`.

## Layout

```
src/
  index.ts       # export the engine DOs; default-export engine({ dags })
  dags/
    index.ts     # barrel of defineDag() registrations
    daily-pricing.ts
    ...
cloudflare.config.ts  # badagWorker(): D1, ASSETS, DO export, asset routing
vite.config.ts        # badag() UI assets + cloudflare()
```

`src/index.ts` is intentionally the only runtime code in this package:

```ts
import { engine } from "@badag/engine";

import * as dags from "./dags";

export * from "@badag/engine/exports";

export default engine({ dags });
```

## Run

```sh
pnpm install

# Monorepo only: the Vite plugin serves the engine's prebuilt SPA.
pnpm --filter @badag/engine run build:ui

pnpm run db:migrate
pnpm run dev
```

`db:migrate` applies the main D1 schema to the fixed local zero-UUID database. The Durable Object SQLite migrations run inside each run's DO.

The dashboard is at <http://localhost:5173/> and redirects to <http://localhost:5173/_badag/>. The Worker serves JSON under `/api/*`.

## API

| Route                  | Method | Description                          |
| ---------------------- | ------ | ------------------------------------ |
| `/api/dags`            | `GET`  | Registered DAG summaries             |
| `/api/dags/:key`       | `GET`  | Compiled graph spec and findings     |
| `/api/dags/:key/runs`  | `POST` | Create and start a run               |
| `/api/runs`            | `GET`  | Recent runs, optionally `?dagKey=`   |
| `/api/runs/:id`        | `GET`  | Run row plus node and event snapshot |
| `/api/runs/:id/cancel` | `POST` | Cancel a running workflow            |

```sh
curl http://localhost:5173/api/dags
curl -X POST http://localhost:5173/api/dags/daily-pricing/runs \
  -H 'content-type: application/json' -d '{}'
curl http://localhost:5173/api/runs
```

`POST /runs` returns `{ run, workflow }`; `workflow` is the per-run snapshot (run, nodes, events). The run detail page exposes node status, output, error, and the event log.

## DAGs

`src/dags/index.ts` re-exports each DAG as a `defineDag(...)` registration. `engine({ dags })` compiles and validates every registration at module load: duplicate keys and graph/dialect findings fail startup.

Sample DAGs cover sensors, delays, branches, short-circuit gates, fan-out/fan-in, trigger rules, retries, and cross-DAG triggers. They are compiled with `@badag/dialect-airflow`.

Registration is compile-time. A DAG implementation is JavaScript in this Worker's bundle, so adding or changing a DAG requires a deploy; D1 stores the spec and revision, not executable code.

## Worker configuration

`badagWorker()` from `@badag/engine/config` owns:

- `MAIN_DB`: auto-provisioned in production; fixed zero-UUID id locally.
- `ASSETS`: the engine UI's static assets.
- `WorkflowOrchestrator`: the SQLite Durable Object export.
- `assets.notFoundHandling: "none"` and `runWorkerFirst: ["/api/*"]`.

Do not share modules between `cloudflare.config.ts` and the Worker runtime. The Cloudflare Vite plugin adds every module imported by the config file to `server.fs.deny`; a runtime module imported by both fails to load in dev. The engine keeps its config constants local to `src/config.ts` for this reason.

## Storage

- Main D1 catalog: DAGs, revisions, tasks/edges, run index.
- Per-run DO SQLite: one run, node snapshot, edges, attempts, event log.

A run row is created in D1 first; the DO named `run-<id>` owns execution. The two databases share the run id, not a foreign key.
