# @badag/sdk

Authoring API for Badag. It ships the dialect: the executable `dag(key, meta)` builder, presets, `>>` / `<<` notation, trigger rules, and graph checks.

## Install

```sh
pnpm add @badag/sdk
```

ESM-only, ships declaration files.

## Usage

```ts
import { dag, task } from "@badag/sdk";

const extract = task("extract", { run: () => 42 });
const load = task("load", { run: () => "stored" });

export const etl = dag("etl", { description: "Extract and load the warehouse" })
    .parse`${extract} >> ${load}`;
```

`etl` is a `DialectDAG`:

```ts
interface DialectDAG<Key extends string = string> {
    readonly key: Key;
    readonly description: string | undefined;
    readonly schedule: DagSchedule | readonly DagSchedule[] | undefined;
    readonly defaultInput: Readonly<Record<string, unknown>> | undefined;
    parse(strings: TemplateStringsArray, ...operands: WiringOperand[]): this;
    add(definition: AnyNodeDefinition): this;
    addAll(definitions: readonly AnyNodeDefinition[]): this;
    link(from: string, to: string, label?: string): this;
    build(): BuiltDAG;
    spec(): GraphSpec;
}
```

The builder is executable: `parse` registers the nodes an expression names and the edges between them, so the graph is wired as it is written. `build()` separates the two channels — a frozen `GraphSpec` and the implementation map keyed by node key.

## API

```ts
dag(key: string, meta?: DagMeta): DialectDAG
```

```ts
interface DagMeta {
    readonly description?: string;
    readonly schedule?: DagSchedule | readonly DagSchedule[];
    readonly defaultInput?: Readonly<Record<string, unknown>>;
}
```

- `key` is the DAG id; it must follow the dialect's key convention.
- `meta.description` is optional; a blank one is dropped.
- `meta.schedule` is one cron schedule or an array of them; each must declare a non-empty `cron`.
- `meta.defaultInput` is the input the catalog falls back to when a run declares none.

`parse` is a tagged template and returns the same builder, so calls chain:

```ts
dag("etl").parse`${extract} >> ${load}`;

dag("etl", { description: "Nightly load" }).parse`${source} >> ${extract}`
    .parse`${extract} >> ${load}`;
```

A call is transactional: a rejected operand, label, edge, or duplicate leaves the DAG unchanged. A node already registered is reused only when its type, config, and implementation match, so an expression may be repeated.

## Building

Presets register nodes; notation registers edges; `build()` returns the `GraphSpec` and implementation map the runtime consumes.

```ts
import { dag, task } from "@badag/sdk";

const extract = task("extract", { run: () => 42 });
const load = task("load", { run: () => "stored" });

const etl = dag("etl").parse`${extract} >> ${load}`;
const built = etl.build();

built.spec; // frozen GraphSpec
built.implementations; // node key -> implementation
```

`check(spec)` returns the structural and dialect findings together; `checkDialect(spec)` returns only the dialect rules. The runtime rejects a DAG that reports any.

Bitshift notation:

- `a >> b` — `b` is downstream of `a`.
- `a << b` — `b` is upstream of `a`.
- `[a, b]` — a group; every endpoint on one side is wired to every endpoint on the other.

An edge out of a router carries the target's key as its route label; every other edge is unlabeled.

## Presets

| Preset | Role | Config | Notes |
| --- | --- | --- | --- |
| `task` | compute | — | the work |
| `branch` | router | `branches` | selects route labels |
| `sensor` | waiter | `pollIntervalMs` | predicate and interval |
| `delay` | waiter | `durationMs` | fixed wait |
| `shortCircuit` | router | `branches: ["run","skip"]` | two fixed labels |
| `trigger` | compute | `dagId`, `waitForCompletion` | targets another DAG |

Every preset accepts `description`, `config`, and `triggerRule`; `task` also accepts `output`. No preset declares an input schema: callbacks receive only their node key.

## Exports

| Export | Summary |
| --- | --- |
| `dag`, `DialectDAG` | The executable builder and its metadata fields |
| `task`, `branch`, `sensor`, `delay`, `shortCircuit`, `trigger` | The dialect's presets |
| `check`, `checkDialect`, `DIALECT_FINDING_CODE` | Graph findings, dialect findings, and their codes |
| `DialectFinding`, `DialectFindingCode` | Finding types |
| `parseNotation` | Parse one bitshift wiring expression |
| `isDagKey`, `assertDagKey`, `dagKeyError`, `DAG_KEY_MAX_LENGTH`, `DAG_KEY_PATTERN` | The dialect's key convention |
| `TRIGGER_RULE_ENUM`, `DEFAULT_TRIGGER_RULE`, `TriggerRule` | Activation-policy names accepted by presets |
| `compileDags`, `installRegistry`, `getRegistry` | Registry compilation and installation |
| `DagMeta`, `DagSchedule`, `DagBuilder`, `DagsInput`, `RegisteredDag` | Registration metadata and registry types |

Type exports also cover the preset option and config types.

## Scope

The SDK authors and builds DAGs. It does not execute them or persist state; Durable Object orchestration and storage live in `@badag/runtime`.

## Development

```sh
pnpm run build
pnpm run test
pnpm run typecheck
```
