# @badag/engine

Installable DAG engine for Cloudflare Workers: Durable Object orchestration, D1 catalog, scheduler-ready runtime, JSON API, and a prebuilt dashboard.

The host Worker remains the deployment unit. The engine supplies its handler, Durable Object exports, config helper, and UI assets.

## Host integration

```ts
// src/index.ts
import { engine } from "@badag/engine";

import * as dags from "./dags";

export * from "@badag/engine/exports";

export default engine({ dags });
```

```ts
import { badagWorker } from "@badag/engine/config";
// cloudflare.config.ts
import { defineConfig } from "cf/config";

import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig(({ mode }) => ({
    worker: badagWorker({ name: "my-worker", entrypoint, mode }),
}));
```

```ts
// vite.config.ts
import { badag } from "@badag/vite";
import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite-plus";

export default defineConfig({
    plugins: [badag(), cloudflare({ viteEnvironment: { name: "ssr" } })],
});
```

## Agent contract

- Entry `.` exports `engine()`, `defineDag()`, and public types. Authoring stays outside the engine: hosts use `@badag/sdk` for `task`, presets, and constants. `defineDag()` and `DagsInput` accept any structural `DagBuilder` (`key`, `build()`), so the engine never depends on the authoring package's nominal builder type.
- Entry `./exports` is a pure barrel of Durable Object classes. The host must re-export it with `export *` and the config helper must declare each export.
- Entry `./config` is the Node-side Worker config helper. Keep it free of Worker runtime imports. It declares `cf` as an optional peer dependency.
- Entry `./ui/*` maps to the prebuilt SPA.

Durable Object export keys are namespace identities. `WorkflowOrchestrator` is frozen; renaming it requires a Cloudflare DO rename/tombstone migration.

## DAG registration

`engine({ dags })` accepts a module namespace, array, single DAG builder, or a `defineDag(...)` registration. It compiles every DAG once, runs `@badag/sdk`'s `check()`, rejects duplicate keys and findings, and installs the registry in the isolate.

The registry is a `Symbol.for("badag.engine.registry")` slot on `globalThis`. The statically exported Durable Object reads it lazily, so `engine({ dags })` must run in the Worker entrypoint before any request or alarm.

DAG implementations are functions in the Worker bundle. Registration is compile-time; D1 stores specs and revisions, not code. Adding a DAG requires a deploy.

## Runtime

- `WorkflowOrchestrator`: one SQLite Durable Object per run. `start()` is idempotent; `alarm()` advances the graph and schedules the next wake-up; `status()` returns run, nodes, and events; `cancel()` cancels non-terminal nodes.
- Main D1: `dags`, `dag_revisions`, `dag_tasks`, `dag_edges`, `dag_runs`.
- DO SQLite: `workflow_runs`, `workflow_nodes`, `workflow_edges`, `workflow_attempts`, `workflow_events`.
- Routing: a router selects labels; an edge is active when unlabeled or its label is selected; trigger rules decide over route-active incoming edges.
- Sensors, delays, and child-trigger waits persist `wake_at` and resume on alarms, so they survive isolate eviction.

`ctx.exports` is used for same-Worker DO access; `badagWorker()` declares `enable_ctx_exports` only when the host compatibility date predates its default.

## API

Mounted under `/api`:

- `GET /api/dags`, `GET /api/dags/:key`
- `POST /api/dags/:key/runs`
- `GET /api/runs?dagKey=`
- `GET /api/runs/:id`
- `POST /api/runs/:id/cancel`

The UI is served at `/_badag/`. `ASSETS` is required; the handler redirects `/`, serves the SPA shell for navigation under `/_badag/`, and lets asset requests fall through to the assets binding.

## Build

```sh
pnpm run build:ui   # Vite SPA -> ui-dist/
pnpm run build:lib  # vp pack -> dist/
pnpm run build      # both
```

`vp pack` uses `loader: { ".sql": "text" }` so the packed library contains its migration SQL and consumers need no SQL plugin. The SPA is a separate Vite build because tsdown has no HTML pipeline.

`vp pack` also emits one `.d.ts` per entry. The declaration build runs `tsrs`, the repo's compiler, through tsdown's native generator because TypeScript 7 no longer ships the compiler API the default generator needs. Engine's public types reference `@badag/sdk`, a runtime dependency, so its declarations stay external; `@badag/core` is bundled for runtime and excluded from the declaration graph.

`pnpm publish` (or `npm publish`) runs `prepack`, which builds the SPA and the library. `publishConfig.access` is `public` for the scoped name.

`@badag/vite` serves `ui-dist/` in dev and emits it into the client build under `_badag/` for production. The Cloudflare Vite plugin adds config imports to `fs.deny`; do not move the config helper's constants into a module the runtime also imports.

## Not yet implemented

Scheduler Durable Object, recurring cron schedules, one-off `runAt`, attempt history in the snapshot, runtime D1 migration ownership, and auth. The current API supports immediate runs, cancel, DAG listing, run listing, and node/event inspection.
