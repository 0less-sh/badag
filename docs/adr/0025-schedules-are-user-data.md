# Schedules are user data, not DAG metadata

**Status**: Accepted.

Schedules live in the main D1 catalog and are created, listed, and deleted
through the API and dashboard. DAG definitions carry only their description and
default input; the SDK has no schedule option.

## Context

An earlier design put schedule metadata on `dag(key, { schedule })`. That fixed
a DAG's recurring occurrences at build time: changing a time, timezone, or input
required a deploy, only one schedule per DAG was natural, and the definition
would have to carry clock state. Users need multiple schedules per DAG,
editable without redeploying, with validated expressions and per-schedule input.

## Decision

- Remove schedule metadata from DAG definitions and the SDK.
- Store schedules in `MAIN_DB` with DAG reference, five-field cron expression,
  IANA timezone (default `UTC`), optional input, and `nextRunAt`.
- Validate cron expressions and timezones on the server when a schedule is
  created; the dashboard uses the same exported validators.
- The `Scheduler` Durable Object owns one alarm for the earliest due schedule and
  starts one run per due slot with trigger type `schedule` and an idempotent run
  key. A schedule for a DAG that is no longer registered does not create a run.
- `defaultInput` remains on the DAG builder as the fallback when a run supplies
  no input; a schedule's own input overrides it.

## Consequences

- Schedules are user data: they survive DAG redeploys and can be edited without
  touching definition code.
- The SDK and graph spec stay free of time and timezone vocabulary.
- The catalog owns schedule state, and the scheduler reads due rows from it.
- Missed occurrences are not replayed in bulk; a due schedule fires once and
  advances to the next occurrence after the current time.

## Considered options

- **Keep schedule metadata on the DAG builder.** Rejected: deploy-bound,
  one-to-one with a DAG, and mixes definition data with mutable runtime state.
- **Store schedules in each run's Durable Object.** Rejected: schedules span
  runs and DAGs and need catalog-level listing and management.
- **Use Cloudflare Cron Triggers per Worker.** Rejected: one Worker cron cannot
  represent user-created per-DAG schedules with per-occurrence input and
  timezones.

