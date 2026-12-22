# Graph spec and implementations are separate channels

**Status**: Accepted.

A compiled graph is pure data: a spec version, a DAG key, node entries of `key`, `type`, and `config`, labeled edges, and a content revision. The callbacks and output schemas that execute nodes live in a separate implementation registry keyed by node key (and scoped to the DAG at registration). The node key is the only join between the two.

## Context

Keeping callbacks on registered task definitions made a defined graph impossible to serialize: callbacks vanish from JSON, and a persisted snapshot names behavior it cannot rehydrate. A database could store keys, types, config, and edges but had nowhere to put a callback, and a build-local identity cannot also be a durable key. Separating the channels removes the reason for retaining code in the definition data.

## Decision

- The spec is `{ specVersion, key, revision, nodes, edges }`; nodes carry `key`, `type`, and an open JSON `config`; edges carry `from`, `to`, and an optional `label`.
- `revision` hashes the canonical form: nodes sorted by key, edges sorted by `(from, to, label)`. The spec keeps insertion order for display, so reordering independent declarations does not create a new revision.
- Implementations are registered separately: `(dagKey, nodeKey) → implementation`. An implementation carries the callable and any output schema it declares.
- A duplicate node key inside one DAG is an error. There is no behavior comparison and no "first registration wins".
- A built DAG exposes both channels: the spec for persistence and the implementation registry for execution.

## Consequences

- The spec round-trips as JSON and can be stored, diffed, and replayed without the source tree.
- A node declared without code is legal in the builder; the runtime's registration check or dispatch rejects it where code is required.
- Declaring the same node definition in two DAGs reuses its key and code independently.
- The implementation registry is build-local and is never persisted.

## Considered options

- **Keep callbacks on definitions and persist source text.** Rejected: source text is build-local and minification rewrites it.
- **Serialize a reference such as a module path plus export name.** Rejected as the primary mechanism: it couples the spec to a bundler layout, while a key-based registry works for bundles, tests, and in-process runs alike.
- **Keep behavior comparison for duplicate keys.** Rejected: with implementations outside the spec, a repeated key has no second behavior to compare.

