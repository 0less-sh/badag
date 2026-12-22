# Node keys are declared

**Status**: Accepted. Supersedes the content-derived and source-text-derived identity approaches in the earlier ADRs. [ADR 0010](0010-graph-spec-and-implementations-are-separate-channels.md) separates the spec from implementations; no hash is used for identity.

A node definition's key is supplied by the caller as the first argument to every preset (and to `defineNode`). The dialect validates it against the key convention, the definition carries it, and registration stores exactly that key. Nothing derives or rewrites identity from behavior.

A DAG is identified by its DAG id; nodes are identified by their node keys. The node map, implementation registry, spec edges, routing, and checks all use the declared keys.

## Consequences

- Node keys are stable across builds. Minification does not affect them, so they can be persisted or compared between runs.
- Reusing a key inside one DAG is an error regardless of behavior; implementations are registered separately from the spec, so there is no behavior comparison.
- Cross-DAG reuse works: the same definition carries the same key into every DAG that registers it.
- DAG ids and node keys are separate namespaces: a node key is unique within one DAG, while a DAG id names the whole graph.
- Because a route label is a target's node key ([ADR 0017](0017-route-labels-are-node-keys.md)), declaring a branch also names the identity it routes to.

## Considered options

- **Derive identity from content or callback source text.** Rejected: source changes under minification, closures with different captured values collide, and the result is build-local.
- **Use a declared name plus an internal hash as key.** Rejected: it leaves two identifiers to keep in sync.
- **Require globally unique keys across DAGs.** Rejected: keys are scoped to a DAG, so two independent graphs may both contain `extract`.

