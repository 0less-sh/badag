# @badag/core

Internal, task-agnostic graph core for Badag: a graph primitive plus a DAG builder. It owns nodes, edges, topological order, transactional mutations, structural checks, serializable specs, and the implementation registry. It has no dialect vocabulary and is bundled into `@badag/sdk` and `@badag/runtime`.

## Installation

Private workspace package; not published directly. Install dependencies from a repository checkout:

| Package manager | Command |
| --- | --- |
| vp | `vp install` |
| npm | `npm install` |
| pnpm | `pnpm install` |
| yarn | `yarn install` |
| bun | `bun install` |

## Usage

```ts
import { DAG, checkSpec, createGraph, defineNode } from "@badag/core";

const graph = createGraph("pricing");
graph.addNodes([
    { key: "extract", type: "task" },
    { key: "load", type: "task" },
]);
graph.link("extract", "load");
graph.order(); // ["extract", "load"]
graph.spec(); // { specVersion: 1, key, revision, nodes, edges }

const extract = defineNode({ key: "extract", type: "task", run: () => 1 });
const load = defineNode({ key: "load", type: "task", run: () => 2 });
const built = new DAG("pricing")
    .add(extract)
    .add(load)
    .link("extract", "load")
    .build();

checkSpec(built.spec); // []
built.implementations.get("extract");
await built.hash();
```

`build()` separates the frozen, serializable `spec` from the implementation map keyed by node key. Mutations are transactional: a rejected batch leaves no partial node, edge, or implementation.

## API

- `createGraph(key)` / `Graph`: `addNodes`, `link`, `order`, `spec`.
- `defineNode(definition)` / `DAG`: `add`, `addAll`, `link`, `spec`, `build`, `hash`.
- `build()` returns `{ spec, implementations, hash }`.
- `checkSpec(spec)` reports `duplicate-node`, `unknown-node`, `self-edge`, and `cycle` findings without throwing.
- Helpers: `canonicalStringify`, `freezeConfig`, `orderSpec`, `SPEC_VERSION`, `GRAPH_FINDING_CODE`.
- Types include `GraphSpec`, `GraphNode`, `GraphEdge`, `GraphFinding`, `NodeDefinition`, `BuiltDAG`, `Implementation`, `NodeContext`, and `NodeLog`.

## Contributing

Open an issue or pull request at [get-badag/badag](https://github.com/get-badag/badag). Run `vp install`, `vp check`, and `vp test run` before submitting changes.

## License

Apache-2.0. See [LICENSE](../../LICENSE).
