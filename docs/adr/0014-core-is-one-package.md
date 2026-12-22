# Core is one package; the dialect lives in the SDK

**Status**: Accepted.

`@badag/core` owns the task-agnostic graph layer and the node-definition layer. The dialect lives inside `@badag/sdk`, which bundles core. `@badag/runtime` depends on `@badag/sdk` and bundles core for its own use. There is no separate dialect package and no published core package.

## Context

Splitting `@badag/graph`, `@badag/dag`, and a dialect package made the dependency direction visible, but the split packages were private and always consumed together. The dialect has no independent consumer or release; its vocabulary changes with the SDK as one definition API.

## Decision

- Keep the graph and node-definition layers as `src/graph` and `src/dag` inside `@badag/core`, with one dependency direction: `dag` may import `graph`, never the reverse.
- Export both layers from the core package root for use inside the workspace.
- `@badag/sdk` owns the dialect (`src/dialect`) and the DAG registry (`src/registry`), and bundles `@badag/core` into its published output.
- `@badag/runtime` depends on `@badag/sdk` for definitions and registry compilation; it imports core utilities internally and bundles them at build time.
- Remove old package names. No compatibility shims.

## Consequences

- Fewer package boundaries and no package resolution boundary between graph and definition layers; the layering is enforced by source layout and tests.
- Published consumers only install `@badag/sdk` (definitions) and `@badag/runtime` (execution).
- If the graph layer ever needs independent publication, it can be extracted again; there is no release pressure today.

## Considered options

- **Keep graph and definition as separate published packages.** Rejected: both are internal workspace packages and every consumer imports both.
- **Merge the dialect into core.** Rejected: core stays task- and syntax-agnostic; the dialect vocabulary changes independently.
- **Move graph and definition into `@badag/sdk`.** Rejected: the runtime needs graph utilities and bundling core separately keeps that seam explicit.

