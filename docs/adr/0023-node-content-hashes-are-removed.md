# Node content hashes are removed

**Status**: Accepted. Supersedes the withdrawn content-hash decision described below.

Node definitions and DAGs once exposed an asynchronous content hash over type,
config (minus description), and callback source text, computed lazily with
SHA-256. No consumer ever read it: the SDK registry ignores it, the runtime
stores and executes specs and implementations without it, and the catalog,
scheduler, and dashboard never call it. Identity is the declared node key
([ADR 0009](0009-node-keys-are-declared.md)); the persisted content identity is
the graph spec's `revision` ([ADR 0010](0010-graph-spec-and-implementations-are-separate-channels.md)).

## Decision

- Remove `hash()` from node definitions, `DAG`, and `BuiltDAG`, and remove the
  `hashSource` definition option and the SHA-256 hash module.
- Keep the spec `revision` (FNV-1a over canonical JSON) as the only content
  identity. It covers node types, config, edges, and the spec version.
- `shortCircuit` no longer carries a source override; its registered wrapper
  callback remains its implementation.

## Consequences

- Defining and building a DAG does no cryptographic work. `build()` returns
  `{ spec, implementations }`.
- The published SDK surface loses an asynchronous digest that looked like a
  version but was build-local and changed under minification.
- Behavior-change detection across builds is intentionally absent; if a
  consumer needs it, it should be designed with that consumer rather than
  carried unused on definitions.

## Considered options

- **Keep the hash as optional build metadata.** Rejected: no caller, no
  cache, and no runtime consumer; unused surface invites misuse as an identity.
- **Fold behavior source into `revision`.** Rejected: source text is
  build-local, and revision describes persisted spec data.
- **Expose the hash only on built DAGs.** Rejected: still no consumer, and it
  costs an async method on the build artifact.

