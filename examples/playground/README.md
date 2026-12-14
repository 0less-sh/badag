# Playground

A headless Badag starter Worker. It contains DAG definitions, a Worker entrypoint, and config; the engine runtime, API, and persistence come from `@badag/engine`. There is no dashboard and no static asset binding.

## Layout

```
src/
  index.ts       # export the engine DOs; default-export engine({ dags })
  dags/
    index.ts     # barrel of DAG builders
    daily-pricing.ts
    ...
cloudflare.config.ts  # badagWorker(): D1 + DO export
vite.config.ts        # cloudflare()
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
pnpm run db:migrate
pnpm run dev
```

`db:migrate` applies the main D1 schema to the fixed local zero-UUID database. The Durable Object SQLite migrations run inside each run's DO.

The Worker serves the API under `/api`: oRPC for typed clients and REST/OpenAPI for everything else. Point an oRPC client at the contract from `@badag/engine/contract`.

## API

| RPC procedure | REST endpoint                | Input         |
| ------------- | ---------------------------- | ------------- |
| `dags.list`   | `GET /api/dags`              | none          |
| `dags.get`    | `GET /api/dags/{key}`        | `{ key }`     |
| `runs.create` | `POST /api/dags/{key}/runs`  | `{ input? }`  |
| `runs.list`   | `GET /api/runs`              | `{ dagKey? }` |
| `runs.get`    | `GET /api/runs/{id}`         | `{ id }`      |
| `runs.cancel` | `POST /api/runs/{id}/cancel` | `{ id }`      |

- Scalar reference: <http://localhost:5173/api/docs>
- OpenAPI document: <http://localhost:5173/api/openapi.json>

The typed contract (and an `EngineClient` type) is exported from `@badag/engine/contract`.

```ts
import type { EngineClient } from "@badag/engine/contract";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";

const client: EngineClient = createORPCClient(
    new RPCLink({ origin: "http://localhost:5173", url: "/api" })
);

const dags = await client.dags.list();
const { run, workflow } = await client.runs.create({
    key: "daily-pricing",
});
```

`runs.create` returns `{ run, workflow }`; `workflow` is the per-run snapshot (run, nodes, events).

## DAGs

Each module in `src/dags/` exports one DAG builder from `@badag/sdk`, written as `dag(key, meta).parse` with bitshift notation. `src/dags/index.ts` is a bare re-export barrel, because the builder carries its own metadata. `engine({ dags })` compiles and validates every DAG at module load: duplicate keys, graph findings, and nodes the runtime could not execute all fail startup.

Sample DAGs cover sensors, delays, branches, short-circuit gates, fan-out/fan-in, trigger rules, retries, and cross-DAG triggers. They are compiled with `@badag/sdk`.

The DAG set is fixed at compile time. A DAG's implementations are JavaScript in this Worker's bundle, so adding or changing a DAG requires a deploy; D1 stores the spec and revision, not executable code.

## Worker configuration

`badagWorker()` from `@badag/engine/config` owns:

- `MAIN_DB`: auto-provisioned in production; fixed zero-UUID id locally.
- `WorkflowOrchestrator`: the SQLite Durable Object export.

Do not share modules between `cloudflare.config.ts` and the Worker runtime. The Cloudflare Vite plugin adds every module imported by the config file to `server.fs.deny`; a runtime module imported by both fails to load in dev. The engine keeps its config constants local to `src/config.ts` for this reason.

## Storage

- Main D1 catalog: DAGs, revisions, tasks/edges, run index.
- Per-run DO SQLite: one run, node snapshot, edges, attempts, event log.

A run row is created in D1 first; the DO named `run-<id>` owns execution. The two databases share the run id, not a foreign key.
