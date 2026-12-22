# Runtime is per-run Durable Objects over a main D1 catalog

**Status**: Accepted.

The host Worker remains the deployment unit. `@badag/runtime` supplies a Worker
handler factory, statically exportable Durable Object classes, and a config
helper. The main D1 database is the catalog; each run gets its own SQLite
Durable Object that owns the run's snapshot, execution, and event log; one
singleton Durable Object owns cron schedules.

## Context

A DAG definition changes rarely and is pure data; runs are mutable, queryable,
resumable, and need isolated durable state. A single Worker deployment can hold
many runs, some waiting on timers, sensors, or child runs. Executing a run inside
a fetch isolate loses state on eviction, and storing every run in one shared D1
database makes per-run coordination and long-lived waits harder. Cloudflare
Workflows was considered and rejected for the default runner because of step
result caps, step limits, and replay constraints.

## Decision

- The host exports `WorkflowOrchestrator` and `Scheduler` from
  `@badag/runtime/exports`, declares them through `badagWorker()`, and wraps the
  entrypoint with `runtime({ dags })`. The runtime compiles and validates the
  DAG registry at module load and installs it for the statically exported DOs.
- Main D1 (`MAIN_DB`) is the catalog: DAGs, immutable DAG revisions with their
  serialized specs, node/edge rows, schedules, the run index, and auth tables.
  A run row is created in D1 before its orchestrator starts.
- `WorkflowOrchestrator` is a per-run SQLite Durable Object named `run-<id>`; it
  holds one run, its node snapshot, edges, attempts, and append-only events,
  advances from alarms, cancels, and serves the run-event WebSocket. Methods are
  serialized through the object's lock.
- A run executes against its pinned spec revision from the catalog. Startup and
  advance fail the run if the Worker no longer registers that exact revision, so
  changing a DAG definition requires draining old runs or re-creating them.
- **Schedules** live in the catalog and are owned by the singleton `Scheduler`
  Durable Object: one alarm, one run per due occurrence, idempotent via a run key
  containing the schedule id and slot.
- **Trigger tasks** create child runs in the catalog (linking parent run and
  trigger node key, with a depth limit of 8) and start their orchestrators.
- Main-database migrations are bundled and applied idempotently before runtime
  database work, using `d1_migrations` bookkeeping compatible with `cf d1
  migrations apply`. The Vite plugin also applies them to the local dev database.
  Orchestrator SQLite migrations run inside each DO on first use.
- Run events are persisted before they are published to WebSocket subscribers;
  the socket replays the log as a snapshot and then streams new events.

## Consequences

- One run's SQLite state is isolated in one Durable Object; there is no
  cross-run database lock and no foreign key between the D1 run row and the DO's
  run row, so they link by numeric run id only.
- The D1 catalog supports listing runs, schedules, and revisions without waking
  every run's object; the DO is the execution authority and terminal status is
  mirrored back to the catalog.
- The DO export names are namespace identities; changing them is a migration.
- A run cannot cross a DAG revision change: in-flight runs of an old revision
  fail when their orchestrator rescans the current registry.
- The runtime is headless; static assets and dashboard routing remain host
  configuration.
- Auto-migration costs one D1 check in a fresh isolate and makes first-run setup
  work on a fresh production database without a manual migration step.

## Considered options

- **Run everything in one global Durable Object.** Rejected: all runs serialize
  on one object and one SQLite database; one run's failure or load affects all.
- **Store runs only in D1.** Rejected: no per-run isolation, no DO alarm
  scheduling, and no hibernatable WebSocket subscription per run.
- **Cloudflare Workflows as the runner.** Rejected for now: step result limits,
  retention and step caps, and replay determinism constrain the spec/attempt
  model; an adapter remains possible later.
- **Persist implementations with DAGs.** Rejected: code is build-local; specs
  and revisions persist, implementations ship in the Worker bundle keyed by node
  key.

