# Installable engine and starter layout

Investigation date: **2026-12-13**. Package versions and doc pages were observed on
that date.

Scope: how to turn `examples/playground` into a starter that contains only DAG
definitions and a Worker entrypoint, while moving the workflow runtime, HTTP API,
persistence, migrations, scheduling, and UI into `@badag/engine`. This is an
evidence report and design recommendation, not an implementation.

---

## 1. Answer in one page

The deployment unit must remain the starter Worker. Cloudflare does not deploy a
library as a nested Worker, and a Durable Object class only becomes addressable
when the **entrypoint module exports the class and the Worker config declares
it**. Therefore the engine cannot own the Worker by itself; it must give the
starter three small things:

1. A Worker handler factory: `engine({ dags })`.
2. Re-exportable Durable Object classes: `export * from "@badag/engine/exports"`.
3. A config helper and a Vite plugin that wire the D1 binding, DO exports,
   asset routing, and UI assets.

Recommended starter entrypoint:

```ts
import * as dags from "./dags";
import { engine } from "@badag/engine";

export * from "@badag/engine/exports";

export default engine({ dags });
```

Recommended starter `cloudflare.config.ts`:

```ts
import { defineConfig } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };
import { badagWorker } from "@badag/engine/config";

export default defineConfig(({ mode }) => ({
    worker: badagWorker({
        name: "my-dag-worker",
        entrypoint,
        mode,
    }),
}));
```

`mode` is required because the D1 binding is name-based (auto-provisioned) in
production but id-based locally.

Recommended starter `vite.config.ts`:

```ts
import { cloudflare } from "@cloudflare/vite-plugin";
import { badag } from "@badag/vite";
import { defineConfig } from "vite-plus";

export default defineConfig({
    plugins: [
        badag(),
        cloudflare({ viteEnvironment: { name: "ssr" } }),
    ],
});
```

With that shape:

- `src/dags/*.ts` is the only product code in the starter.
- `engine()` compiles and validates the DAG registry once at module load.
- The engine serves `/api/*`; the SPA is served by Cloudflare static assets.
- The engine owns both D1 schemas, both migration streams, the per-run Durable
  Object, the scheduler Durable Object, and the UI.
- One Worker deployment contains one engine instance. The engine relies on
  `ctx.exports` for same-Worker DO access, so no DO bindings and no extra
  service bindings are needed.

The main **non-obvious constraint** is DAG implementations. They are functions
inside the Worker bundle, not data in D1. Durable Object classes exported by the
engine are static module exports; they cannot receive the starter's DAG registry
through `env` or a binding. The engine therefore needs a module-scoped registry
populated by `engine({ dags })` before any DO request runs. This is safe in a
Worker (one bundle, one engine per isolate), but it is a singleton and must be
documented and implemented with `Symbol.for` so duplicate package chunks cannot
create two registries.

The second non-obvious constraint is `ctx.exports`. It is enabled by default
from compatibility date `2025-11-17`, but a library cannot assume the starter's
date. The config helper should add the `enable_ctx_exports` compatibility flag
and require the DO classes to be present in the entrypoint exports.

---

## 2. Current state

### 2.1 Runtime lives in the example

The working runtime is in `examples/playground/src/workflow/`:

| File | Responsibility |
| --- | --- |
| `orchestrator.ts` | `WorkflowOrchestrator` DO: start, status, cancel, alarm, cross-DAG trigger hooks |
| `engine.ts` | Run lifecycle: prepare graph, advance, settle, cancel, fail, snapshot |
| `nodes.ts` | Compute/router/delay/sensor/trigger execution |
| `policy.ts` | Route selection, trigger rules, readiness |
| `state.ts` | Node transitions and event log |
| `catalog.ts` | Main D1 catalog and run index |
| `types.ts`, `values.ts` | Shared types and boundary helpers |

The HTTP API is `examples/playground/src/app.ts`. The DAG registry is
`examples/playground/src/dags/index.ts`; it compiles `AirflowDAG` instances and
resolves implementations through `getDag()`.

`examples/playground/src/workflow/orchestrator.ts` imports the starter registry
directly:

```ts
import { getDag } from "../dags/index.ts";
```

and uses `ctx.ctx.exports.WorkflowOrchestrator` for loopback DO access. Those are
the two couplings that block moving the runtime into a package.

### 2.2 Schemas already live in the engine

`@badag/engine` already owns the schemas and migrations:

- `packages/engine/src/db/main/schema.ts`: `dags`, `dag_revisions`,
  `dag_tasks`, `dag_edges`, `dag_runs`.
- `packages/engine/src/db/orchestrator/schema.ts`: `workflow_runs`,
  `workflow_nodes`, `workflow_edges`, `workflow_attempts`, `workflow_events`.
- `packages/engine/src/db/*/migrations/`: SQL and journal files.

The example imports those schemas through source subpaths
(`@badag/engine/db/main`, `@badag/engine/db/orchestrator`). The main D1 migration
is applied with `cf d1 migrations apply` and a fixed local UUID in
`examples/playground/package.json`.

The current engine package is not yet the runtime:

- `packages/engine/src/index.ts` is a TanStack Start server entry with a
  one-route demo UI.
- `packages/engine/src/exports.ts` is an older, unused `TaskOrchestrator`
  placeholder.
- `packages/engine/src/routes/*` is a "Welcome to TanStack Start" page.
- `packages/engine/package.json` builds with `vp build` (the app) while `pack`
  is a separate `vp pack` command.

A build of the current engine (`pnpm run build` in `packages/engine`) produced
an SSR worker bundle plus client JS/CSS under
`.cloudflare/output/v1/workers/default/assets/`, but no `index.html`. That is
expected for a TanStack Start SSR build and is another reason the installable
engine UI should be a plain SPA with a real shell.

### 2.3 What the current runtime already provides

- Immediate run creation and DO start: `POST /workflows` in
  `examples/playground/src/app.ts`.
- Cancel: `POST /workflows/:id/cancel`; DO method `cancel` in
  `orchestrator.ts`.
- List DAGs: `GET /dags`, `GET /dags/:key`.
- List runs: `GET /workflows`.
- Per-run snapshot: `GET /workflows/:id`, backed by `getSnapshot()` in
  `workflow/engine.ts`; it returns `run`, `nodes`, and `events`.

Gaps against the five requested features:

| Requirement | Current state | Missing |
| --- | --- | --- |
| Schedule or run immediately | Immediate run only | Recurring schedule, one-off delayed run, scheduler state |
| Cancel a run | Running run cancel works | Cancel a scheduled/queued run |
| List runnable DAGs | `GET /dags` from in-memory registry | Schedule metadata, persisted registration status |
| List running instances | `GET /workflows` (last 50, optional DAG filter) | Status filter, pagination, scheduled runs |
| Task results/logs | Snapshot includes latest node output/error and events | `workflowAttempts` are not returned; no per-node log endpoint |

Additional runtime gaps found in the current code:

- `dag_runs.runKey` is never written by `createRun`, so the unique
  `(dagId, runKey)` index is currently unused
  (`examples/playground/src/workflow/catalog.ts:148-172`).
- `workflow_attempts` is written by `state.ts`/`nodes.ts` but omitted from
  `getSnapshot()` (`workflow/engine.ts:199-220`).
- There is no `console.*` logging or log table in the runtime or DAGs. "Logs"
  must be defined as structured events/attempts, not captured stdout.
- Run-level `output` is never written in either database; a run's result exists
  only on its terminal node (`workflow/engine.ts:263-270`;
  `workflow/catalog.ts:249-265`).
- A crash between `createRun` and `stub.start` leaves a `running` row forever;
  only a caught `start` error marks it failed
  (`examples/playground/src/app.ts:95-116`).
- `createRun` sets `startedAt` at insert time, not when the orchestrator actually
  starts, so scheduled runs would look started before they run
  (`workflow/catalog.ts:148-172`).
- Cancelling a parent run does not cascade to child runs created by `trigger`
  nodes; the child is a separate DO (`workflow/nodes.ts:299-414`).
- An in-flight `implementation.run` cannot be interrupted; JavaScript is
  single-threaded, so cancellation can only take effect between execution turns.
  This is a semantic limit, not a bug.
- Duplicate DAG keys silently last-win in the current `Map`
  (`examples/playground/src/dags/index.ts:61`). The engine must throw.
- `ENUM_NODE_STATUS.Queued` is declared but never written
  (`packages/engine/src/db/orchestrator/constants.ts`).

A useful fact for scheduling already exists: `dag_runs.runKey` is unique per
`(dagId, runKey)` and its comment explicitly anticipates scheduler-generated
run keys (`packages/engine/src/db/main/schema.ts`). That is the idempotency
seam for a scheduler.

---

## 3. Platform constraints and evidence

### 3.1 Durable Object exports, `ctx.exports`, and libraries

Cloudflare requires each DO class to be exported by the Worker and declared in
the Worker's `exports` config. A class that appears only in code is ignored until
declared. The config validation compares code exports, the `exports` declaration,
and provisioned namespaces. See
<https://developers.cloudflare.com/durable-objects/reference/durable-objects-migrations/>.

A library can define the class and the consumer can re-export it. The export
**key** is the binding key that `ctx.exports` and the config use; the internal
JavaScript class name is irrelevant. Miniflare derives the DO namespace identity
from `${workerName}-${exportKey}`, and the platform reconciles code exports
against the config with `config_export_not_in_code` /
`orphaned_provisioned_namespace` errors. `@cffn/cffn` compiles every DO
definition to a class named `CompiledDurableObject`, so this is already true in
the current runtime.

The Cloudflare Vite plugin emits a virtual entry equivalent to
`export * from "virtual:cloudflare/user-entry"` and sets
`preserveEntrySignatures: "strict"`, so a re-exported class survives bundling
with its export key intact
(`@cloudflare/vite-plugin@2.0.3/dist/cloudflare-environment-CCEI-a6B.mjs`). The
`export *` form in the desired starter entry is supported.

Two consequences follow:

- **Freeze the engine's DO export names now.** A rename is a namespace rename,
  not a code refactor; deployed consumers need a `renamed` tombstone. The repo
  currently has `TaskOrchestrator` in `packages/engine/cloudflare.config.ts` and
  `WorkflowOrchestrator` in `examples/playground/cloudflare.config.ts`. Pick
  `WorkflowOrchestrator` plus `EngineScheduler` and use them everywhere before
  publishing.
- Keep `@badag/engine/exports` a pure barrel: no `default`, no duplicate
  identifiers, no non-class runtime values. `export *` is name-flattening, and a
  duplicate export is a silent build break.

`ctx.exports` provides loopback bindings for top-level exports:

- a `WorkerEntrypoint` (or a fetch handler) becomes a service binding;
- a `DurableObject` subclass declared with storage becomes a DO namespace;
- a declared `WorkflowEntrypoint` becomes a Workflow binding.

It is available on `ExecutionContext` and on `DurableObjectState.exports`. A DO
namespace appears there only when the class is declared in the Worker's
`exports` config with storage. See
<https://developers.cloudflare.com/workers/runtime-apis/context/#exports> and
<https://developers.cloudflare.com/durable-objects/api/state/#exports>.

`ctx.exports` is gated by the `enable_ctx_exports` compatibility flag, enabled by
default on compatibility dates on or after `2025-11-17`. See
<https://developers.cloudflare.com/workers/configuration/compatibility-flags/#enable-ctx-exports>.
The config helper should add the flag explicitly.

**Consequence:** the engine should expose a dedicated `exports` entrypoint
containing only the DO classes. `export *` from that module is safe and matches
the desired starter shape. The engine should not rely on `env` bindings for its
own DOs; `ctx.exports` avoids two extra binding declarations and works from the
default handler and from inside the scheduler DO.

There is a type-generation coupling too. `cf` generates:

```ts
interface GlobalProps {
    mainModule: InferMainModule<WorkerConfig>;
    durableNamespaces: InferDurableNamespaces<WorkerConfig>;
}
```

and `ctx.exports` is typed only after a class name appears in
`GlobalProps.durableNamespaces`
(`examples/playground/.cloudflare/types/index.d.ts:14901-14931`). That set comes
from the Worker config's `exports` keys. A config helper that emits those keys is
therefore not just convenience: without it, `ctx.exports.WorkflowOrchestrator`
is untyped (or missing) in the starter.

### 3.2 Worker handler composition

A Worker's default export can be a plain `ExportedHandler` object produced by a
library. The engine handler is just `fetch` (plus optionally `scheduled` later),
so `engine({ dags })` can return a Hono-backed `ExportedHandler<EngineEnv>`.

Named exports are separate from the default export. A DO class re-export must be
a top-level module export of the consumer entrypoint; it cannot be added to the
default handler object. `export *` never carries a `default`, and the engine's
`exports` barrel must not define one. That is why the starter needs both lines:

```ts
export * from "@badag/engine/exports";
export default engine({ dags });
```

### 3.3 Static assets and the UI

`cf`'s Worker config has no `assets.directory`; the Vite client build output is
the asset source, including Vite's `publicDir`. See
<https://developers.cloudflare.com/cf/projects/cloudflare-config/> ("An
assets-only Worker can omit entrypoint... cloudflare.config.ts does not have an
assets.directory field. In Vite projects, the static assets are the output of
Vite's client build, which includes Vite's publicDir").

This means the engine UI cannot be served directly from `node_modules` at
runtime. It must become part of the consumer's client build. The viable seam is a
Vite plugin that:

- in dev, serves the prebuilt engine UI files through Vite middleware;
- in build, emits those files into the client environment so they land in the
  client build output.

The Cloudflare Vite plugin sets the client environment's output directory to
the Build Output assets directory,
`.cloudflare/output/v1/workers/<worker>/assets`. `cf build` and
`vp build` + `cloudflare()` both use the same Build Output writers, so a plugin's
client-environment `emitFile` lands in the uploaded asset set. A literal
`dist/client` copy does not; that directory is not used by this toolchain
(`@cloudflare/vite-plugin@2.0.3/dist/index.mjs:1356`,
`@cloudflare/build-output-utils@1.0.2/dist/index.mjs:112-114`). The exact
`emitFile` behavior still needs a spike; see §9.

Serve the UI under a reserved prefix rather than `/`:

```ts
// engine config helper
env: {
    MAIN_DB: bindings.d1({ name: `${name}-main` }),
    ASSETS: bindings.assets(),
},
assets: {
    notFoundHandling: "none",
    runWorkerFirst: ["/api/*"],
}
```

Why the `ASSETS` binding: in dev, `@cloudflare/vite-plugin` replaces the assets
binding with a handler that calls Vite's dev middleware stack
(`@cloudflare/vite-plugin@2.0.3/dist/websockets-DCZrkWln.mjs:2183-2190`). The
same `env.ASSETS.fetch()` call therefore serves the engine UI in dev (through the
plugin's `configureServer` middleware) and the real asset set in production.
Without the binding, dev and production would take different paths.

Why `/_badag/`: the engine owns a namespaced UI prefix, so it cannot collide with
a consumer's own pages or API routes. Static assets under `/_badag/` remain
asset-first and keep CDN caching. Only `/api/*` must run the Worker first.
Unknown asset paths fall through to the Worker because `notFoundHandling` is
`none`; the handler serves `/_badag/index.html` for navigation requests and lets
other misses return the asset 404.

Since compatibility date `2025-04-01`, navigation requests prefer asset serving,
so `/api/*` must be in `run_worker_first` to reach the API even when opened in a
browser. See
<https://developers.cloudflare.com/workers/static-assets/routing/worker-script/>
and
<https://developers.cloudflare.com/workers/static-assets/routing/single-page-application/>.

Handler routing sketch:

```ts
const url = new URL(request.url);

if (url.pathname.startsWith("/api/")) {
    return api.fetch(request, env, ctx);
}

if (url.pathname === "/") {
    return Response.redirect(new URL("/_badag/", url), 302);
}

if (
    url.pathname.startsWith("/_badag/") &&
    request.headers.get("sec-fetch-mode") === "navigate"
) {
    const shell = new URL("/_badag/index.html", request.url);
    return env.ASSETS.fetch(new Request(shell, request));
}

return env.ASSETS.fetch(request);
```

Scoping the navigation fallback to `/_badag/` prevents the engine from hijacking
a consumer's own routes. Unknown non-UI paths get the asset 404. The UI is built
with `base: "/_badag/"` so its script and stylesheet URLs match the emitted
prefix.

### 3.4 D1 persistence and migrations

D1 `batch()` runs statements in order in one SQLite transaction and commits them
together; if a statement or the commit fails, none of the changes take effect.
`exec()` accepts one or more queries separated by newlines and is explicitly
recommended for maintenance and one-shot tasks such as migration jobs. See
<https://developers.cloudflare.com/d1/worker-api/d1-database/>.

The CLI migration flow writes a `d1_migrations` table with the schema:

```sql
CREATE TABLE "d1_migrations"(
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT UNIQUE,
    applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
);
```

`cf d1 migrations apply` requires a **database UUID**, not a binding name
(<https://developers.cloudflare.com/d1/reference/migrations/>). That is friction
for a starter: the UUID is not known until the database is provisioned, and the
database name may be enough for local development.

Mechanically, the engine can apply its own migrations at runtime:

1. Create `d1_migrations` if absent.
2. Read applied names.
3. For each unapplied migration, execute its statements plus an
   `INSERT INTO d1_migrations(name) ...` in one `batch()`.
4. Cache the completed promise per isolate.

`batch()` is transactional, and `d1_migrations.name` is a UNIQUE claim, so the
migration and its bookkeeping row either both commit or both roll back.
`cf d1 migrations apply` itself applies a file with `exec()` plus the
bookkeeping insert; `batch()` is stricter than the CLI here.

But D1 has no advisory locks, no `SELECT ... FOR UPDATE`, and no cross-invocation
session state. Running DDL from arbitrary fetch isolates means concurrent
migration attempts and a cold-start stall on a single-threaded database. The
docs call `exec()` "less safe" and recommend it only for maintenance/one-shot
migration jobs. Therefore:

- **Default recommendation for a production template:** ship the migrations and
  a `db:migrate` wrapper, and have the Worker fail with an actionable error if
  `d1_migrations` is missing. This is the Cloudflare-recommended path.
- **Zero-step starter mode (acceptable):** run migrations in exactly one
  single-flight owner, e.g. the `EngineScheduler` DO's `init`, using `batch()` +
  the unique `d1_migrations` claim. The request path only calls the owner's
  `ensureSchema()` RPC, memoized per isolate. Never run DDL from multiple fetch
  isolates.

The CLI path still needs care: `cf d1 migrations apply` requires a database UUID,
not a binding/name, and a package's migration `--dir` must point into the
installed `dist` tree. A small `badag migrate` wrapper can resolve the UUID from
`cf d1 list` and the directory from `@badag/engine/package.json`; otherwise the
template's script must hardcode the installed path. This is friction, but it is
visible and operatable.

Both modes can share the same `d1_migrations` names, so switching between them
does not reapply migrations. Runtime migration still needs a spike (§9) to
verify concurrent behavior and CLI interop.

The per-run DO already uses Durable Object SQLite and a Drizzle migrator. That
migration stream stays inside the engine and is applied in `init`; the engine
should use the existing `applyMigrations` marker to avoid a migrator transaction
on every cold start.

### 3.5 Scheduling

Two native mechanisms fit:

**Cloudflare Cron Triggers.** The Worker exports `scheduled(controller, env,
ctx)`. `controller.cron` identifies the expression and
`controller.scheduledTime` identifies the slot. The config declares cron
expressions with `triggers.scheduled({ schedule })`
(<https://developers.cloudflare.com/workers/runtime-apis/handlers/scheduled/>).
Cron triggers are configured outside the Worker, are limited to 5 per account on
Free and 1,000 on Paid, and have a 15-minute wall-clock limit per invocation
(<https://developers.cloudflare.com/workers/platform/limits/>). The docs warn
that scheduled invocations can be missed until configuration propagation
completes, and cron triggers are not fired automatically in local dev.

The controller surface is only `{ scheduledTime, cron, noRetry() }`; there is no
delivery id and no `retryCount`
(`@cloudflare/workers-types@5.20261209.1/index.d.ts:2618-2622`). Cron delivery is
not documented as at-least-once, so treat it as best-effort and dedupe on
`scheduledTime`. DO alarms, by contrast, expose `alarmInfo.retryCount`/
`isRetry` and are explicitly at-least-once.

**Durable Object alarms.** Each DO has one alarm. Alarms are at-least-once,
retried automatically with exponential backoff starting at 2 seconds, up to six
retries; the handler must catch errors and set the next alarm if it wants
indefinite retries. A single DO can own many schedules by storing them and
rescheduling itself
(<https://developers.cloudflare.com/durable-objects/api/alarms/>).

A scheduler DO is the better fit for this starter because:

- schedules can live in the DAG registry, not duplicated in
  `cloudflare.config.ts`;
- the same mechanism handles recurring schedules and one-off `runAt` requests;
- no `scheduled` handler or cron config is required from the starter author;
- `dag_runs.runKey` already provides idempotency per slot.

Cost: one extra DO class export (`EngineScheduler`) and one more DO namespace.
That is acceptable; the per-run orchestrator is already a DO.

A scheduler DO also gives a testable seam: expose a `tick(now)` RPC so tests and
local development can advance schedules without waiting for wall-clock alarms.

### 3.6 Cloudflare Workflows is not the default runner

Cloudflare Workflows can run durable code with `step.do`, `step.sleep`,
`step.waitForEvent`, retries, and dynamic loops. It is a legitimate future
adapter. It is not a drop-in replacement for the current per-run DO runtime:

- non-stream step results are limited to 1 MiB;
- state is retained for 3 days on Free and 7 days by default on Paid (up to 30);
- a Workflow supports 1,024 steps on Free and 10,000 by default on Paid;
- a Workflow must have at least one `step`;
- step replay determinism constrains changing the graph spec of an in-flight run;
- per-step results are not the engine's own durable audit log.

Sources:
<https://developers.cloudflare.com/workflows/reference/limits/> and
<https://developers.cloudflare.com/workflows/build/workers-api/>.

The current DO runtime already implements route selection, trigger rules,
sensors, delays, cross-DAG triggers, cancellation, and an event/attempt log. It
stores state in per-run SQLite with no 1 MiB step-result cap and no 7-day
retention cap. Rewriting it onto Workflows would trade control for managed
scheduling without removing the need for the engine's own catalog and logs.
Recommendation: keep the DO runtime; add a Workflows-backed runner later only if
operational requirements (e.g. very long steps or managed retries) justify it.

A Workflows adapter would need one generic `DagRunWorkflow` class, parameterized
by `{ dagKey, runId }`, because `export *` cannot synthesize one class per DAG.
Its `run()` would be a deterministic interpreter over `step.do` results; step
names and control flow must be reproducible on replay, and every node result is
capped at 1 MiB. That is a separate project, not the first engine extraction.

---

## 4. Recommended package layout

```
packages/engine/
  src/
    index.ts                 # engine(), defineDag(), public types
    contract.ts              # pure constants: export names, binding name, routes
    exports.ts               # WorkflowOrchestrator, EngineScheduler (DO classes)
    config.ts                # badagWorker() for cloudflare.config.ts
    http/
      app.ts                 # Hono app mounted at /api
      schemas.ts             # request validation
      dto.ts                 # API response types shared with UI
    registry/
      compile.ts             # normalize/validate the dags module namespace
      types.ts               # DagRegistration, DagsInput
      schedule.ts            # cron parsing, next-slot computation
    runtime/
      orchestrator.ts        # per-run DO
      scheduler.ts           # EngineScheduler DO
      engine.ts              # run state machine
      nodes.ts               # node execution
      policy.ts              # routing/trigger rules
      state.ts               # persisted transitions/events
      catalog.ts             # main D1 catalog/run index
      types.ts
      values.ts
    db/
      main/                  # D1 schema, constants, SQL migrations, runtime migrator
      orchestrator/          # DO SQLite schema, migrations, migrator
    ui/                      # React + TanStack Router SPA source, base "/_badag/"
  dist/
    index.mjs / .d.mts
    exports.mjs / .d.mts
    config.mjs / .d.mts
  ui/                        # index.html + hashed assets (outside dist)
```

`packages/vite` remains the host integration adapter:

```
packages/vite/src/index.ts   # badag(): serve/emit packages/engine/ui
```

The resulting starter is deliberately small:

```
examples/playground/
  cloudflare.config.ts     # defineConfig + badagWorker()
  vite.config.ts           # badag() + cloudflare()
  package.json             # engine + dev tooling only
  tsconfig.json
  src/
    index.ts               # export * from engine/exports; export default engine({dags})
    dags/
      index.ts             # barrel of DAG registrations
      daily-pricing.ts
      ...
```

It no longer contains `workflow/`, `app.ts`, `env.ts` (unless the user wants a
custom binding type), Hono/arktype/drizzle dependencies, or a migration command.

Why keep the Vite plugin separate:

- `@badag/engine/config` and `@badag/engine/exports` must stay free of Vite and
  Node-only imports; they are loaded by `cloudflare.config.ts` and the Worker.
- `@badag/vite` is already the documented host plugin package. Making it
  non-empty again avoids putting Vite into the engine runtime.
- The engine still owns the UI build and assets; the plugin only locates and
  injects them.

### 4.1 Public entrypoints

`@badag/engine`:

```ts
export function engine(config: { dags: DagsInput }): EngineHandler;

export function defineDag(
    dag: AirflowDAG,
    meta?: {
        description?: string;
        schedule?: string | { cron: string; timezone?: string };
    }
): DagRegistration;

export interface EngineEnv {
    MAIN_DB: D1Database;
    ASSETS: Fetcher;
}

export interface EngineHandler extends ExportedHandler<EngineEnv> {
    // deliberately no DO classes here; they are named exports
}
```

`@badag/engine/exports`:

```ts
export { WorkflowOrchestrator } from "./runtime/orchestrator.ts";
export { EngineScheduler } from "./runtime/scheduler.ts";
```

`@badag/engine/config`:

```ts
export function badagWorker(options: {
    name: string;
    entrypoint: string | WorkerModule;
    mode?: string;
    databaseName?: string;
    databaseId?: string;
    localDatabaseId?: string;
    compatibilityDate?: string;
}): WorkerConfig;
```

`mode` is needed because `bindings.d1({ name })` auto-provisions on deploy, but
local dev needs a concrete id. The starter config should use
`defineConfig(({ mode }) => ({ worker: badagWorker({ ..., mode }) }))` and the
helper should fall back to the zero UUID locally.

The helper fills:

```ts
{
    compatibilityDate: options.compatibilityDate ?? "2026-12-01",
    compatibilityFlags: ["enable_ctx_exports"],
    env: {
        MAIN_DB: options.databaseId
            ? bindings.d1({ id: options.databaseId, name: options.databaseName })
            : options.mode === "production"
              ? bindings.d1({ name: options.databaseName ?? `${options.name}-main` })
              : bindings.d1({
                    id: options.localDatabaseId ?? "00000000-0000-4000-8000-000000000000",
                    name: options.databaseName ?? `${options.name}-main`,
                }),
        ASSETS: bindings.assets(),
    },
    exports: {
        WorkflowOrchestrator: exports.durableObject({ storage: "sqlite" }),
        EngineScheduler: exports.durableObject({ storage: "sqlite" }),
    },
    assets: {
        notFoundHandling: "none",
        runWorkerFirst: ["/api/*"],
    },
}
```

It should **not** add a `scheduled` trigger. The scheduler DO owns time.
`@badag/engine/config` is imported by `cloudflare.config.ts`, which runs in
Node, so it must not import the Worker runtime, DO classes, or any
`cloudflare:workers` module. It needs `cf` as a peer dependency for
`bindings.d1()` / `exports.durableObject()`; the starter already has `cf` as a
dev dependency.

### 4.2 The DAG registry is a singleton

The DAG implementations are functions. DO constructors receive only
`(ctx, env)`, and env values must be structured-cloneable bindings, so the
registry cannot be passed through `env`. The engine therefore needs a
module-scoped registry:

```ts
const REGISTRY = Symbol.for("badag.engine.registry");

interface Registry {
    readonly dags: ReadonlyMap<string, CompiledDag>;
    readonly schedules: readonly CompiledSchedule[];
}

const store = globalThis as typeof globalThis & {
    [REGISTRY]?: Registry;
};

export function installRegistry(registry: Registry): void {
    store[REGISTRY] = registry;
}

export function getRegistry(): Registry {
    const registry = store[REGISTRY];
    if (registry === undefined) {
        throw new Error("Call engine({ dags }) in the Worker entrypoint before using the engine");
    }
    return registry;
}
```

`Symbol.for` is deliberate: if a bundler duplicates the engine module between
the `.` and `./exports` entrypoints, both copies still read the same global
registry. The invariant is one engine per Worker isolate. `engine()` may replace
the registry on HMR or test reset; document that.

Module evaluation order makes this safe: ESM evaluates imported modules before
the entry body, and the runtime constructs DO instances only after the entry
module has initialized. `engine({ dags })` therefore installs the registry before
any fetch, RPC, or alarm can call a DO method. The `export *` line may define the
classes first; they look up the registry lazily.

The factory alternative — `const app = engine({ dags }); export const {
WorkflowOrchestrator } = app;` — removes the singleton but adds boilerplate and
couples the starter to class names. It is the fallback if multi-engine-in-one-
Worker ever becomes a requirement. The recommended shape uses static exports and
the global registry because it matches the starter's intended one-line export
surface.

### 4.3 DAG registry shape

`src/dags/index.ts` is a barrel:

```ts
export { dailyPricing } from "./daily-pricing.ts";
export { warehouseEtl } from "./warehouse-etl.ts";
```

Each file uses `defineDag`:

```ts
import { branch, createDAG, sensor, task } from "@badag/dialect-airflow";
import { defineDag } from "@badag/engine";

export const dailyPricing = defineDag(
    createDAG("daily-pricing")
        .parse`${sourceReady} >> ${extract} >> ${route}`
        .parse`${route} >> ${[us, eu]}`
        .parse`${[us, eu]} >> ${publish}`,
    {
        description: "Price the daily vendor drop per region.",
        schedule: "0 6 * * *",
    }
);
```

`DagsInput` should accept:

- an `AirflowDAG` (no schedule metadata);
- a `DagRegistration` from `defineDag` (description + schedule);
- a module namespace object whose values are either of the above;
- optionally an array of either for explicit registration.

Normalization rules:

- read the canonical DAG key from `dag.key` / `dag.spec.key`, not from the
  JavaScript export name (ADR 0009);
- duplicate keys throw at startup;
- unknown values in the namespace throw, so a helper accidentally exported from
  the barrel is not silently ignored;
- call `check()` once per DAG at startup; any finding makes the DAG not
  runnable. For a starter, fail fast on an invalid DAG; alternatively persist the
  findings and mark only that DAG unrunnable. Pick one and document it;
- never use `instanceof DAG`. Core can be duplicated by bundlers or peer
  resolution; duck-type on `.build()`/`.spec` instead.

`defineDag` should not build a new DSL. It attaches metadata to the existing
`AirflowDAG`/`BuiltDAG` and returns a frozen registration object. The DAG author
still writes the existing `createDAG(...).parse` chain.

Suggested entry fields beyond `description`/`schedule`:

```ts
interface DagEntry {
    readonly dag: AirflowDAG<string> | BuiltDAG;
    readonly description?: string;
    readonly defaultInput?: Readonly<Record<string, unknown>>;
    readonly schedule?: DagSchedule | readonly DagSchedule[];
    readonly [DAG_ENTRY]?: true; // brand set by defineDag
}
```

Keep `maxRunning`/concurrency out of v1 unless the UI needs it; it adds
scheduler state without a current requirement.

**Registration is compile-time.** A DAG's spec is data, but its
implementations are JavaScript functions. D1 can store the spec and revision; it
cannot store executable code. Therefore "register a DAG" means "include it in
the Worker bundle and pass it to `engine({ dags })`", and a new DAG requires a
deploy. A UI that uploads new DAG code would need a separate code-loading
mechanism (for example Cloudflare Worker Loader or a sandbox); that is not part
of this extraction. The UI can list and run the compiled registry; it cannot
invent new implementations at runtime.

---

## 5. Persistence design

### 5.1 Main D1 catalog

Keep the existing main schema and add scheduler state:

```
dags
dag_revisions
dag_tasks
dag_edges
dag_runs
dag_schedules        # one row per recurring schedule from the registry
dag_run_requests     # one row per one-off scheduled run
```

Suggested scheduler tables:

```sql
CREATE TABLE dag_schedules (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    dag_id          INTEGER NOT NULL REFERENCES dags(id) ON DELETE CASCADE,
    cron            TEXT NOT NULL,
    timezone        TEXT NOT NULL DEFAULT 'UTC',
    catch_up        TEXT NOT NULL DEFAULT 'skip', -- skip | latest | all
    paused          INTEGER NOT NULL DEFAULT 0,
    input           TEXT,
    last_slot       INTEGER,
    next_run_at     INTEGER,
    created_at      INTEGER NOT NULL,
    updated_at      INTEGER NOT NULL
);
CREATE UNIQUE INDEX dag_schedules_dag_cron_idx ON dag_schedules(dag_id, cron);

CREATE TABLE dag_run_requests (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    dag_id          INTEGER NOT NULL REFERENCES dags(id),
    run_at          INTEGER NOT NULL,
    input           TEXT,
    status          TEXT NOT NULL DEFAULT 'pending', -- pending | cancelled | started
    run_id          INTEGER,
    created_at      INTEGER NOT NULL
);
```

Recurring runs use `dag_runs.runKey = "cron:" + slotIso`; one-off runs use
`runKey = "request:" + requestId`. The existing unique index
`(dag_id, run_key)` makes the scheduler idempotent under duplicate alarms.

`dag_runs.status` should stay `running | succeeded | failed | cancelled`; a
scheduled-but-not-started run lives in `dag_run_requests`, not in `dag_runs`.
This keeps the run state machine unchanged.

### 5.2 Per-run DO SQLite

Keep the existing orchestrator schema. Add nothing for scheduling; the
orchestrator starts only when a run is actually created. The DO alarm remains
the only timer inside a run.

`getSnapshot()` should include `workflowAttempts` in addition to `nodes` and
`events`, so the UI can show retry history and per-attempt output/error. Add
this before building the run-detail page.

### 5.3 Runtime migrations

The migration SQL must be in the bundle; Workers have no filesystem. Two ways to
do that:

1. **Loader (preferred):** set tsdown's `loader: { ".sql": "text" }` and keep the
   existing Drizzle-generated modules that import `.sql` files. The packed
   library contains the SQL text; the consumer needs no SQL plugin.
2. **Generated TS module:** emit
   `db/main/migrations/migrations.ts` as ordered
   `{ name, sql }[]` and the orchestrator journal with SQL string literals. This
   is a fallback if the loader path is unreliable in `vp pack`.

At startup, split each D1 migration's SQL on Drizzle's
`--> statement-breakpoint` marker. The D1 migration owner then executes:

```ts
await db.batch([
    ...migration.statements.map((sql) => env.MAIN_DB.prepare(sql)),
    env.MAIN_DB.prepare(
        "INSERT INTO d1_migrations (name) VALUES (?)"
    ).bind(migration.name),
]);
```

The `d1_migrations` table is created first. This is compatible with the CLI's
bookkeeping table if names match. The batch is transactional, and the unique
`name` claim makes a duplicate attempt fail without partial schema changes.

The DO migration continues to use
`applyMigrations(storage, latestTag, () => migrate(db, migrations))`; the DO's
SQLite migrator has its own marker and does not need the D1 table.

D1 migration ownership is the important constraint. The runtime path must be
executed by one single-flight owner (the scheduler DO), never by arbitrary fetch
isolates. The CLI path remains the production-recommended alternative.

---

## 6. Scheduling design

### 6.1 EngineScheduler DO

One singleton DO named `scheduler` (via `idFromName`). It owns a single alarm and
a `blockConcurrencyWhile`-protected `exclusive` queue, matching the existing
orchestrator pattern.

On `init`/`start`:

1. Ensure main-DB schema (single-flight migration owner, or verify the CLI
   applied it).
2. Upsert every compiled DAG and revision.
3. Sync `dag_schedules` rows from the registry: insert/update cron, timezone,
   catch-up policy, input, and paused state; disable rows whose DAG no longer
   declares a schedule.
4. Compute the earliest `next_run_at`; set the alarm.

The same `ensureCatalog(env)` operation must run at every engine entrypoint
(fetch and scheduler tick), memoized per isolate with a module-level promise.
`POST /runs` needs the `dagId`/`revisionId`, so it cannot rely on the in-memory
registry alone. The existing `registerDag` upserts are already
conflict-tolerant; add one read-back retry to close the narrow window between
an `onConflictDoNothing` insert and its select.

If runtime migrations are enabled, `ensureCatalog` first calls the single-flight
migration owner (the scheduler DO's `ensureSchema` RPC) and caches success per
isolate. It must not run DDL in the HTTP isolate.

On `alarm`:

1. Read due schedules (`next_run_at <= now`) and due one-off requests.
2. For each due schedule slot, create a run idempotently with
   `runKey = "cron:" + slotIso`; if the row already exists, reuse it.
3. Start the run's orchestrator via
   `ctx.ctx.exports.WorkflowOrchestrator` and `getDoStub`.
4. Update `last_run_at` and compute the next slot strictly after now (or the
   latest missed slot; choose a catch-up policy).
5. For one-off requests, create a run with `runKey = "request:" + id`, mark the
   request `started`, and start it.
6. Always set the next alarm in a `finally` block; catch and log errors so the
   alarm is not lost after the runtime's six retries.
7. Reconcile stale `running` rows: a run created but never started (crash between
   insert and `stub.start`) should be restartable or marked failed after a
   threshold. `stub.start` is already idempotent, so the scheduler can re-drive
   it.

The scheduler needs a cron parser. No cron implementation exists anywhere in
the repo today, so add one dependency (e.g. `cron-parser`) or implement a
5-field UTC parser in the engine. Do not hand-roll timezone/DST support; v1
should default to UTC and add IANA timezones only through a parser that already
supports them.

Catch-up policy recommendation: **fire only the most recent missed slot** and
record the skipped slots in the event log. Firing every missed slot after a long
outage can create a thundering herd.

Timezone: default UTC. Support an IANA timezone only if the selected cron parser
does; do not hand-roll DST math.

### 6.2 API for scheduling

Replace the current `/workflows` verbs with a run-centric API under `/api`:

```
GET  /api/dags
GET  /api/dags/:key
POST /api/dags/:key/runs       { input?, runAt? }
GET  /api/runs?status=&dag=&limit=&cursor=
GET  /api/runs/:id
POST /api/runs/:id/cancel
```

Behavior:

- `runAt` absent or in the past: create and start immediately.
- `runAt` in the future: insert a `dag_run_requests` row, wake the scheduler,
  return the request with status `pending`.
- `GET /api/runs` defaults to all runs, supports `status=running|succeeded|
  failed|cancelled` and `dag=`, and includes scheduled requests in a separate
  field or endpoint.
- `GET /api/runs/:id` returns `run`, `nodes`, `attempts`, `events` from the
  per-run DO snapshot. Define "logs" as the structured event/attempt records.
  If console logs are required, add a log sink later; do not pretend Workers
  stdout is queryable history.
- `POST /api/runs/:id/cancel` cancels a queued request or delegates to the
  running orchestrator's `cancel`. Decide whether cancellation cascades to child
  runs created by `trigger` nodes; the current runtime does not. For a starter,
  cascade is the less surprising behavior, but it needs a parent/child index and
  an explicit contract.
- Add `GET /api/dags/:key` returning the compiled spec and findings, not the
  implementation functions (those are not serializable).

The API should return DTOs, not Drizzle rows or `GraphSpec` objects with
functions. Keep the DTOs in one module shared with the UI.

### 6.3 Node context limitation

The current graph contract gives a task implementation only
`NodeContext<Key>`, which is `{ key }` (`packages/core/src/dag/types.ts`). The
starter's sample tasks return constants; they do not read D1, R2, secrets, or
the run input. A real starter will need at least:

```ts
interface EngineNodeContext<Key extends string> {
    readonly key: Key;
    readonly env: EngineEnv;
    readonly input: Record<string, unknown> | null;
    readonly runId: number;
}
```

Because the runtime owns the invocation, it can pass extra properties
structurally today, but DAG authors cannot type them through the dialect's
`task()` preset. Before advertising the template for real workloads, decide
whether `@badag/engine` re-exports its own `task()`/`sensor()` presets with an
engine-aware context, or whether the dialect's context type is extended. This is
separate from packaging but affects the public starter API.

---

## 7. UI design

### 7.1 Static SPA, not TanStack Start SSR

The engine UI is a dashboard with no server-rendered data. The earlier
architecture decision for the dashboard was a static SPA (`docs/adr/
0019-dashboard-is-a-static-spa.md`), and the current TanStack Start app contains
only a demo page. Recommendation:

- Use React + TanStack Router as a plain Vite SPA with `base: "/_badag/"`.
- Build to `packages/engine/ui`.
- Drop `@tanstack/react-start` from the engine runtime; its server entry
  resolves virtual `#tanstack-*` modules only under a Start app build, so it
  cannot be imported as a library handler. Its route generator is also
  root-relative and its `Register.ssr` augmentation would leak into every
  consumer. The dashboard needs none of that.
- Keep the UI build independent from the library build.

Pages:

Browser URLs are under `/_badag/`; client-side routes can be `/`, `/dags/:key`,
`/runs`, and `/runs/:id`.

- `/_badag/` DAG list: key, description, schedule, revision, findings, last run.
- `/_badag/dags/:key` DAG detail: graph, schedule, run-now form.
- `/_badag/runs` run list: status, DAG, trigger, started/finished, duration.
- `/_badag/runs/:id` run detail: node timeline, status, output, error, attempts,
  event log, cancel button.

Polling every 2–5 seconds while a run is active is sufficient. Do not add SSE
or WebSockets until needed.

### 7.2 Asset injection

The `@badag/vite` plugin resolves the engine's prebuilt UI directory and:

- `configResolved`: resolve `@badag/engine/package.json` from the **consumer
  root** with `createRequire(consumerRoot).resolve(...)`, never a bare
  `import.meta.resolve` from the plugin's own location under pnpm;
- `configureServer`: serve `/_badag/*` from the UI directory with a small static
  middleware (or `sirv`), so `env.ASSETS.fetch()` reaches it in dev;
- `generateBundle` on the **client** environment only: emit every UI file with
  `this.emitFile({ type: "asset", fileName: "_badag/" + relativePath, source })`;
- do not copy into the consumer's `dist/client`; that directory is not the asset
  output for this toolchain.

The engine UI is built separately with Vite (Router-only SPA, `base:
"/_badag/"`) to a plain `ui/` directory. `vp pack` does not run Vite's HTML/asset
pipeline, so the UI and the library must be two build steps.

A consumer with no client entry or public assets will not build the Vite client
environment at all. The Cloudflare plugin only checks for
`build.rollupOptions.input` (aliased to `build.rolldownOptions.input` in Vite 8)
or a root `index.html`
(`@cloudflare/vite-plugin@2.0.3/dist/index.mjs:1025`). The plugin must inject a
minimal virtual client entry (via `build.rolldownOptions.input`, not
`rollupOptions`) when none exists, so `generateBundle` runs. The emitted UI files
are written directly and are not part of the worker's `viteMetadata` asset
transfer, so they are not moved by the Cloudflare plugin.

The exact `emitFile`/virtual-entry behavior is the riskiest part of this design.
Before implementation, run the spike in §9.

Fallback if asset injection proves unreliable: build the dashboard as a single
self-contained HTML file and serve it from the engine handler when no asset
matches. This loses caching and asset splitting but preserves the one-worker
contract. Do not fall back to a separate UI Worker unless the user accepts two
deployments.

---

## 8. Packaging and distribution

### 8.1 Build shape

`@badag/engine` should be built with `vp pack` (tsdown/Rolldown), not
`vp build`:

```ts
// ui build: vp build (Vite), outDir "ui", base "/_badag/"
// library build: vp pack
pack: {
    entry: {
        index: "./src/index.ts",
        exports: "./src/exports.ts",
        config: "./src/config.ts",
        "db/main": "./src/db/main/index.ts",
        "db/main/migrations": "./src/db/main/migrations/migrations.ts",
        "db/orchestrator": "./src/db/orchestrator/index.ts",
        "db/orchestrator/migrations": "./src/db/orchestrator/migrations/migrations.ts",
    },
    generator: "tsgo",
    tsgo: { path: "./node_modules/tsrs/bin/tsrs" },
    platform: "neutral",
    loader: { ".sql": "text" }, // inline migration SQL in the shipped JS
    clean: true,
    exports: { customExports(exports) { exports["./ui/*"] = "./ui/*"; return exports; } },
}
```

tsdown has no HTML pipeline, so the SPA must be built separately
(`vp build`) and shipped as `ui/`. It supports multiple entries, declarations,
`loader` for `.sql` text, `copy`, and custom exports; `platform: "neutral"` is
the correct target for Workers (`node_modules/vite/dist/tsdown/index-types.d.ts`,
`node_modules/vite-plus/docs/config/pack.md`).

Build order: UI build first, then pack. Keep the UI in its own `ui/` directory
(or another directory outside `dist`) so tsdown's `clean` cannot delete it, and
add both `dist` and `ui` to `files`.

`package.json` exports:

```json
{
    ".": { "types": "./dist/index.d.mts", "import": "./dist/index.mjs" },
    "./exports": { "types": "./dist/exports.d.mts", "import": "./dist/exports.mjs" },
    "./config": { "types": "./dist/config.d.mts", "import": "./dist/config.mjs" },
    "./db/main": { "types": "./dist/db/main.d.mts", "import": "./dist/db/main.mjs" },
    "./db/main/migrations": { "types": "./dist/db/main/migrations.d.mts", "import": "./dist/db/main/migrations.mjs" },
    "./db/orchestrator": { "types": "./dist/db/orchestrator.d.mts", "import": "./dist/db/orchestrator.mjs" },
    "./db/orchestrator/migrations": { "types": "./dist/db/orchestrator/migrations.d.mts", "import": "./dist/db/orchestrator/migrations.mjs" },
    "./ui/*": "./ui/*",
    "./package.json": "./package.json"
}
```

The starter must not import the `./db/*` subpaths. Keep them as built,
advanced exports only if the schema is intentionally public; otherwise omit
them. They must no longer point at TypeScript source. The runtime and migration
code import these modules internally; the public map exists only for advanced
consumers and tests.

### 8.2 Publish or bundle dependencies

`@badag/engine` currently depends on workspace packages `@badag/core` and
`@badag/dialect-airflow` that are private and source-exported. A published
starter cannot install those. Two viable options:

1. **Publish all runtime packages.** Give `core`, `dialect-airflow`, and
   `engine` versions and build outputs. The starter depends only on engine (plus
   the dialect if DAG files import it directly).
2. **Bundle workspace packages into engine.** Use tsdown's dependency-bundling
   option for `@badag/core` and `@badag/dialect-airflow`, and re-export the
   authoring API from `@badag/engine`. The starter has one runtime dependency.

Recommendation: bundle the workspace graph into `@badag/engine` for the starter
release, while keeping the packages individually publishable later. This avoids
version skew between core, dialect, and engine and keeps the template's
dependency list small. Use tsdown's `deps.alwaysBundle` for `@badag/core` and
`@badag/dialect-airflow`, and `deps.neverBundle` only for packages the consumer
must resolve. Externalize only third-party packages that the consumer must share
(none, in the starter's case) or that cannot be bundled.

Dependency hygiene is part of this. The Cloudflare Vite plugin sets
`resolve.noExternal: true` for the Worker environment, so every runtime
dependency reachable from the entrypoint is inlined into the Worker bundle.
`@badag/engine` must therefore keep React, TanStack Router/Start, Tailwind,
Vite, and other UI/build-time packages out of its runtime dependency graph. The
UI is a separate browser build and must never be imported from `src/index.ts`,
`src/exports.ts`, or `src/config.ts`. Runtime dependencies should be limited to
Hono, arktype, Drizzle, cffn, and the bundled core/dialect code. Verify the
packed Worker bundle and the generated `worker.config.json` in Spike E.

If the authoring API is bundled, `@badag/engine` should re-export the dialect
surface the starter needs (`createDAG`, `task`, `sensor`, `branch`,
`shortCircuit`, `delay`, `trigger`, `TRIGGER_RULE_ENUM`, and the relevant
types). Then a starter DAG file has one runtime import:

```ts
import { createDAG, defineDag, sensor, task } from "@badag/engine";
```

Keeping the dialect package as a separate import is also valid, but it makes the
starter depend on an internal/private package and adds another version to keep
aligned.

`@badag/sdk` is authoring-only (`packages/sdk/src/dag.ts` captures expressions;
there is no compiler yet). Do not use it for the starter until a compiler from
`DagDefinition` to `GraphSpec` exists. The current usable authoring path is
`@badag/dialect-airflow`.

### 8.3 Starter template packaging

For a repository-local template, `examples/playground` is enough after the
changes. For `vp create` / `npm create badag`, add a generator package later:

- Vite+ supports local generator packages through `create.templates` in the root
  `vite.config.ts`; the template must be a workspace package with a `bin`
  (`node_modules/vite-plus/docs/config/create.md`).
- The generator copies the starter skeleton, substitutes the package/Worker
  name, and runs the normal install/format path.

Do not block the engine refactor on publishing a `create-badag` package.

---

## 9. Spikes required before implementation

These are the questions the document cannot settle from docs alone. Each is
small and should be run before committing to the public API.

### Spike A: static DO exports from a library

Build a throwaway consumer with:

```ts
export * from "@badag/engine/exports";
export default engine({ dags });
```

Verify locally with `cf dev`:

1. `ctx.exports.WorkflowOrchestrator` and `ctx.exports.EngineScheduler` resolve.
2. A run starts and an alarm fires.
3. `cf build` output lists both DO exports.
4. A second package copy (import from `.` and `./exports` separately) still
   shares the `Symbol.for` registry.

If this fails, switch to the factory form and re-export classes explicitly.

### Spike B: UI asset injection

Add a minimal `badag()` plugin to the starter that emits one HTML file and one
asset from the engine's `ui/` directory:

1. `cf dev` serves `/_badag/index.html` through `env.ASSETS.fetch()` (which maps
   to Vite middleware in dev) and the API at `/api/*`.
2. `cf build` includes `_badag/index.html` and its assets in
   `.cloudflare/output/v1/workers/default/assets/`.
3. A deep link (`/_badag/runs/123`) gets the SPA shell.
4. A browser navigation to `/api/dags` reaches the Worker and returns JSON.
5. A non-navigation unknown path returns the asset 404, not HTML.

If the client environment is not built without a consumer entry, verify the
virtual-entry workaround via `build.rolldownOptions.input`.

### Spike C: runtime D1 migrations

1. Apply the current main migrations through a Worker `batch()` on a fresh local
   D1.
2. Fire two concurrent requests in separate isolates; only one migration batch
   should win, and the other should observe the applied rows.
3. Confirm `cf d1 migrations list --local` reports the same migrations as
   applied (name compatibility).
4. Confirm a failed migration leaves no partial schema.

### Spike D: scheduler correctness

1. Two schedule slots in the same alarm: two runs, unique `runKey`s.
2. Duplicate alarm (at-least-once): no duplicate run.
3. Long outage: only the latest missed slot fires, with skipped slots logged.
4. Cancel a pending one-off request before its `runAt`.
5. Deploy while an alarm is pending: the new registry/schedule state is
   reconciled without losing the alarm.

### Spike E: package build

1. `vp pack` emits `.mjs`, `.d.mts`; `vp build` emits `ui/`.
2. A clean project installs the packed tarball and typechecks with only
   `@badag/engine` + `@badag/vite`.
3. SQL is inlined; no `.sql` loader is required in the consumer.
4. A consumer typechecks without `@tanstack/react-start` installed.

---

## 10. Migration sequence

### Phase 1 — Move the runtime behind a seam

- Move `examples/playground/src/workflow/*` to
  `packages/engine/src/runtime/*`.
- Replace the direct `getDag()` import with `getRegistry()` lookups passed into
  the runtime functions.
- Move `examples/playground/src/app.ts` to `packages/engine/src/http/app.ts`.
- Keep behavior identical; the example can temporarily import the engine's
  internal runtime during the transition.

### Phase 2 — Public API

- Implement `engine({ dags })`, `defineDag`, `contract.ts`, `exports.ts`, and
  `config.ts`.
- Add `Symbol.for` registry installation and validation.
- Rewrite `examples/playground/src/index.ts` and
  `examples/playground/cloudflare.config.ts`.
- Delete the old `TaskOrchestrator` placeholder and the demo TanStack Start
  routes when the new UI lands.

### Phase 3 — Persistence

- Ship SQL in the packed library (`loader: { ".sql": "text" }`) and implement the
  single-flight D1 migrator (or the `db:migrate` wrapper, or both).
- Remove all example imports of engine schemas; keep `./db/*` only as built,
  advanced subpaths if needed.
- Add scheduler tables and `runKey` conventions.

### Phase 4 — Scheduling and API

- Add `EngineScheduler`.
- Add `runAt`, schedule metadata, run filters, attempts in snapshots, and
  queued-run cancellation.
- Add API tests against a local Worker.

### Phase 5 — UI

- Convert the engine app to a static SPA.
- Build the DAG list, run list, run detail, and cancel/run-now flows.
- Implement `badag()` asset injection and verify dev/build.
- Update `docs/adr/0019` or add a new ADR recording the static-SPA decision for
  the installed engine.

### Phase 6 — Template and distribution

- Reduce `examples/playground` to `src/dags`, `src/index.ts`,
  `cloudflare.config.ts`, `vite.config.ts`, `package.json`, `tsconfig.json`, and
  README.
- Add a `create-badag` generator only after the template is stable.
- Publish the engine/vite packages or bundle the workspace graph.

---

## 11. Risks and open questions

| Risk | Consequence | Mitigation |
| --- | --- | --- |
| `ctx.exports` not enabled by the consumer's compatibility date | DO access throws at runtime | Config helper adds `enable_ctx_exports`; startup checks the classes |
| DO/Workflow export key changes | Namespace identity breaks; deployed data needs a rename tombstone | Freeze `WorkflowOrchestrator`/`EngineScheduler` before publishing; config helper is the only source of truth |
| Duplicate names in the `exports` barrel | Silent build break from `export *` flattening | Keep the barrel to classes only; no default, no duplicate identifiers |
| Engine UI dependencies leak into the Worker bundle | React/TanStack/Tailwind/Vite inlined into the Worker; size/startup risk | Keep UI deps in `devDependencies`; worker entry must not import `ui/`; verify the bundle |
| Runtime DAG registration expected | UI uploads cannot add executable node code | Register at compile time; document deploy requirement |
| `bindings.d1({ name })` used unconditionally | Local dev lacks a concrete database id | Mode-aware config helper + zero-UUID local fallback |
| Starter still carries runtime code | Template drifts from "DAGs only" | Phase 6 acceptance: starter has no workflow/API/DB imports |
| Runtime D1 migration from many isolates | Concurrent DDL/lock failure | Single-flight migrator DO or CLI migrations; never DDL in fetch isolates |
| `export *` flattening collision | Silent build break | Pure exports barrel; assert one class per name |
| Config helper shares a module with the runtime | Dev fails: Cloudflare's Vite plugin adds the config import graph to `server.fs.deny`; the Worker cannot load that module | Keep config literals local and test they match `contract.ts` |
| DO export names drift from config keys | Deploy or runtime failure, and missing `ctx.exports` types | Single `contract.ts`; a test asserts config keys match `exports.ts` and the generated `GlobalProps.durableNamespaces` |
| Duplicate engine module copies create two registries | DO sees no DAGs | `Symbol.for` registry on `globalThis`; module-eval ordering documented |
| DO instantiated before `engine()` installs the registry | Empty registry on alarm | Rely on ESM import-before-body evaluation; add an assert in DO init |
| Vite plugin cannot force a client build without an entry | UI assets missing from deployment | Spike B; virtual client entry or embedded HTML fallback |
| Runtime D1 migration races | Partial schema or startup error | Batch transaction + `d1_migrations`; Spike C; retry on unique conflict |
| D1 `d1_migrations` interop differs from CLI | Migrations reapply | Use the exact CLI table schema and file names; verify with `cf d1 migrations list` |
| DAG revision changes during a run | In-flight run fails the revision check | Document; consider pinning implementations per deploy or accepting failure |
| No authentication on `/api/*` | Anyone can run/cancel DAGs and read logs | Add an `authorize` hook or front with Cloudflare Access before production |
| Task implementations cannot access env/input | Real DAG tasks are limited to constants | Extend the node context or provide engine-aware presets (§6.3) |
| Crash between run insert and DO start | Stuck `running` run forever | Scheduler re-drive + staleness repair (§6.1) |
| Duplicate registry keys | Silent override of a DAG | Throw during registry compile |
| Parent cancel does not stop child runs | Orphaned work after cancellation | Cascade cancel or document the boundary |
| `startedAt` set before actual start | Misleading scheduled-run timestamps | Set it in the orchestrator when it starts, or add `scheduledFor` |
| UI asset path collision with a consumer UI | One collection of assets per Worker | UI is namespaced at `/_badag/`; support a different base later |
| Engine handler owns all non-API navigation | Consumer's own routes get the engine shell | Scope fallback to `/_badag/*`; root redirects there |
| Scheduler DO alarm loses next wake-up after six retries | Schedules stop | Catch errors and always set the next alarm in `finally` |
| Publishing private workspace packages | Starter install fails | Bundle core/dialect into engine or publish them |
| Global registry prevents two engines in one Worker | Architectural limit | Document the one-engine-per-Worker invariant; factory form is the escape hatch |

Security note: the engine API has no authentication in the current example. A
starter that exposes run/cancel/log endpoints publicly is a remote job execution
surface. Before calling the template production-ready, add either a
`badagWorker({ authorize })` hook checked in the Hono middleware or document
Cloudflare Access in front of the Worker. This is separate from the packaging
work but should not be deferred silently.

---

## 12. Decision summary

| Decision | Recommendation | Why |
| --- | --- | --- |
| Deployment topology | One starter Worker | Cloudflare deploy unit; user requirement |
| Engine form | Library + config/Vite helpers | Starter stays DAG-only |
| DO access | `ctx.exports` | No extra bindings; same Worker |
| DO exports | Static `@badag/engine/exports` | Matches `export *` starter shape |
| DAG registry | `Symbol.for` singleton | Functions cannot cross bindings |
| Main persistence | D1 catalog + per-run DO SQLite | Queryable runs; per-run isolation |
| Migrations | Single-flight migrator DO for the zero-step starter; CLI/`badag migrate` for production | Avoids concurrent DDL; CLI-compatible bookkeeping |
| Scheduling | `EngineScheduler` DO alarm | Schedules stay in DAG files; one-off + recurring |
| Runner | Existing per-run DO runtime | Preserves routing/sensors/cancel/logs |
| Cloudflare Workflows | Future adapter, not default | 1 MiB step results, retention and step limits |
| UI | Static SPA at `/_badag/`, injected by `@badag/vite`, served via `env.ASSETS` | No SSR/library server composition; dev/prod parity |
| DAG scheduling metadata | `defineDag(dag, { schedule })` | No dialect change; explicit registration |
| Package build | `vp pack` multi-entry, separate `vp build` for the SPA | Installable library, not an app |
| Config helper dependency | `cf` as a peer of `@badag/engine` | `cloudflare.config.ts` runs in Node and needs `cf/config` builders |
| UI route base | `/_badag/` | Namespaced assets; asset-first caching; dev/prod parity |
| Auth | Hook or Cloudflare Access | Public run/cancel API is unsafe by default |
| UI location | `/_badag/` prefix | Avoids collisions; assets stay asset-first |
| UI dev serving | `env.ASSETS.fetch()` + Vite middleware | Same call path in dev and production |
| Library build | `vp pack` with `platform: "neutral"` + SQL loader | Workers-targeted, no consumer SQL plugin |
| SPA build | Separate `vp build`, Router-only | tsdown has no HTML pipeline; Start is not composable |

---

## 13. References

Primary sources observed 2026-12-13:

- Durable Object class exports:
  <https://developers.cloudflare.com/durable-objects/reference/durable-objects-migrations/>
- `ctx.exports`:
  <https://developers.cloudflare.com/workers/runtime-apis/context/#exports>
- `DurableObjectState.exports`:
  <https://developers.cloudflare.com/durable-objects/api/state/#exports>
- `enable_ctx_exports` compatibility flag:
  <https://developers.cloudflare.com/workers/configuration/compatibility-flags/#enable-ctx-exports>
- Durable Object alarms:
  <https://developers.cloudflare.com/durable-objects/api/alarms/>
- Static assets routing:
  <https://developers.cloudflare.com/workers/static-assets/routing/worker-script/>
- SPA asset routing:
  <https://developers.cloudflare.com/workers/static-assets/routing/single-page-application/>
- Static assets binding:
  <https://developers.cloudflare.com/workers/static-assets/binding/>
- `cf` programmatic configuration:
  <https://developers.cloudflare.com/cf/projects/cloudflare-config/>
- D1 database API (`batch`, `exec`):
  <https://developers.cloudflare.com/d1/worker-api/d1-database/>
- D1 migrations:
  <https://developers.cloudflare.com/d1/reference/migrations/>
- Cron triggers:
  <https://developers.cloudflare.com/workers/runtime-apis/handlers/scheduled/>
- Cloudflare Workflows limits:
  <https://developers.cloudflare.com/workflows/reference/limits/>
- Cloudflare Workflows Workers API:
  <https://developers.cloudflare.com/workflows/build/workers-api/>
- Vite+ create config:
  `node_modules/vite-plus/docs/config/create.md`
- Vite+ pack config:
  `node_modules/vite-plus/docs/config/pack.md`
- Cloudflare Vite plugin:
  <https://developers.cloudflare.com/workers/vite-plugin/>
- TanStack Start SPA mode:
  <https://tanstack.com/start/latest/docs/framework/react/guide/spa-mode>
- TanStack Start static prerendering:
  <https://tanstack.com/start/latest/docs/framework/react/guide/static-prerendering>
- tsdown configuration and dependency bundling:
  <https://tsdown.dev/reference/api/Interface.UserConfig>,
  <https://tsdown.dev/reference/api/Interface.DepsConfig>
- Installed `cf/config` type definitions:
  `node_modules/.pnpm/@cloudflare+config@1.1.1/node_modules/@cloudflare/config/dist/public-wI_LULfS.d.mts`
- Installed Cloudflare Vite plugin build behavior:
  `node_modules/.pnpm/@cloudflare+vite-plugin@2.0.3_.../dist/index.mjs`
- Installed Vite 8 `rolldownOptions` aliasing:
  `node_modules/vite/dist/vite/node/chunks/node.js:4773`
- Installed tsdown types:
  `node_modules/vite/dist/tsdown/index-types.d.ts`

---

## 14. Implementation notes (2026-12-13)

The vertical slice and UI seam were implemented and verified:

- `examples/playground/src/index.ts` matches the target: `export * from
  "@badag/engine/exports"; export default engine({ dags })`.
- The per-run runtime and Hono API moved to `packages/engine/src/runtime` and
  `packages/engine/src/http`; `examples/playground/src/workflow` and `app.ts`
  are gone.
- `badagWorker()` produces the D1/ASSETS/DO/asset config; `cf build` output
  contains `WorkflowOrchestrator`, `MAIN_DB`, `ASSETS`, and the expected assets
  routing.
- `@badag/vite` serves `/_badag/*` in dev and emits the SPA into the client
  build; `cf build` places it under
  `.cloudflare/output/v1/workers/default/assets/_badag/`.
- The browser UI lists DAGs, starts runs, lists runs, shows node output and
  events, and cancels a running run. A live `daily-pricing` run succeeded and a
  live `warehouse-etl` run cancelled successfully.

Two implementation details differ from the first draft:

1. **Config constants are duplicated, deliberately.** The Cloudflare Vite plugin
   adds every module imported by `cloudflare.config.ts` to `server.fs.deny`.
   When `badagWorker` imported `contract.ts` and the runtime also imported it,
   `cf dev` failed with `Failed to load url /@fs/.../contract.ts`. The config
   helper now owns its literals, and `config.test.ts` asserts they match
   `contract.ts`.
2. **The package exports dist JS with source types for now.** `vp pack` emits
   the runtime chunks; `dts` generation is deferred because tsgo is unavailable
   in this workspace and the oxc generator requires isolated declarations.
   `files` includes `src` so source types resolve until declaration generation
   is added.

Still open from the plan: `EngineScheduler`, recurring/one-off scheduling,
`workflowAttempts` in the snapshot, runtime D1 migration ownership, auth, and
declaration generation/publishing.
