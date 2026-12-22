# @badag/sdk

Definition API for Badag DAGs: the executable `dag()` builder, preset nodes, `>>` / `<<` wiring notation, trigger rules, graph checks, and the DAG registry. ESM-only and ships declaration files.

## Installation

| Package manager | Command |
| --- | --- |
| vp | `vp add @badag/sdk` |
| npm | `npm install @badag/sdk` |
| pnpm | `pnpm add @badag/sdk` |
| yarn | `yarn add @badag/sdk` |
| bun | `bun add @badag/sdk` |

## Usage

```ts
import { dag, task } from "@badag/sdk";

const extract = task("extract", { run: () => 42 });
const load = task("load", { run: () => "stored" });

export const etl = dag("etl", { description: "Nightly load" })
    .parse`${extract} >> ${load}`;

const { spec, implementations } = etl.build();
```

Wiring notation:

- `a >> b` makes `b` downstream of `a`.
- `a << b` makes `b` upstream of `a`.
- `[a, b]` wires every node on one side to every node on the other.

`parse` registers the nodes named in the expression and returns the same builder, so calls chain. Rejected wiring leaves the DAG unchanged.

## API

- `dag(key, meta?)` returns a `DialectDAG`. `meta` supports `description` and `defaultInput`.
- `DialectDAG` methods: `parse`, `add`, `addAll`, `link`, `resolve`, `has`, `nodes`, `build`, `spec`.
- Presets:
  - `task` — compute node.
  - `branch` — router with `branches`.
  - `sensor` — waiter with `pollIntervalMs` and a predicate.
  - `delay` — waiter with `durationMs`.
  - `shortCircuit` — router with fixed `branches: ["run", "skip"]`.
  - `trigger` — compute node targeting another DAG via `dagId` and `waitForCompletion`.
- Checks: `check`, `checkDialect`, `DIALECT_FINDING_CODE`.
- Notation and keys: `parseNotation`, `isDagKey`, `assertDagKey`, `dagKeyError`, `DAG_KEY_MAX_LENGTH`, `DAG_KEY_PATTERN`.
- Trigger rules: `TRIGGER_RULE_ENUM`, `DEFAULT_TRIGGER_RULE`, `TriggerRule`.
- Registry: `compileDags`, `installRegistry`, `getRegistry`.

The SDK defines and builds DAGs; execution lives in `@badag/runtime`. Output schemas type callbacks only; the SDK and runtime do not apply them. Schedules and runs are runtime data, not DAG metadata.

## Contributing

Open an issue or pull request at [get-badag/badag](https://github.com/get-badag/badag). Run `vp install`, `vp check`, and `vp test run` before submitting changes.

## License

Apache-2.0. See [LICENSE](../../LICENSE).
