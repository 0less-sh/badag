# Routing is route selection plus activation policy, not conditional edges

**Status**: Accepted. Amended by [ADR 0017](0017-route-labels-are-node-keys.md): an edge out of a router always carries the target key as its label; the labeled-operand override is removed.

An edge may carry a label. A router node selects the labels it activates and may also name non-adjacent node keys. The runtime carries the active route set forward through the graph until a node's activation policy consumes it, and that policy decides whether the node runs or is skipped. Joins are policies on ordinary nodes, not nodes of their own. The definition is never pruned: the executed graph is derived from the spec, the selected labels, and the recorded outcomes.

## Context

Enforcing routing structurally by requiring a branch's direct downstream nodes to equal its declared branch names welds a route name to node identity, so routing to different nodes or to deeper targets requires edges to every possible target. Pruning the definition at compile time would destroy reproducibility, because the executed graph could no longer be reconstructed from stored data.

## Decision

- An edge is `(from, to, label?)`. Ordering ignores labels. Parallel edges between one pair with different labels are allowed.
- In wiring notation an edge out of a router is labeled with the target node's key; every other edge is unlabeled. Core does not assume a node key and a route label are the same string; a hand-built spec or `DAG.link` can set any label, and the dialect check reports mismatches.
- An in-edge is **route-active** when it carries no label or its label is in the active route set. Route activity survives a skipped upstream: the token keeps propagating and skip is recorded as an outcome, not as a lost route.
- A node with incoming edges and no route-active edge is skipped once every predecessor settles. A node a router names directly by key (`targeted`) uses all its incoming edges as route-active. A node with no incoming edges runs.
- Each node carries an activation policy evaluated over its route-active incoming edges: `all_success`, `all_done`, `one_success`, `one_failed`, `none_failed`, `none_failed_min_one_success`, `all_skipped`, plus any future additions. The policy names live in the dialect and are stored as node config; the graph layer stores the config and never interprets it.
- Skip is a terminal outcome and never becomes a failure.
- A join is an activation policy on an ordinary node; there is no join node type.
- Graph cycles stay invalid. Loops and dynamic mapping, if added, are runtime scopes over an acyclic definition, not cycles in the definition.

## Consequences

- Non-adjacent routing works without edges to every target, and without renaming nodes after branch names.
- Targeting a non-adjacent node requires that target's activation policy to tolerate skipped intermediates; `all_success` will not run across a skipped path.
- Reproducibility holds: a run is replayable from the spec revision, the router's selected labels, and the outcomes.
- A router selection is recorded on the node and in the run event log; the active label set accumulates for the run.

## Considered options

- **Conditional edges that prune the definition at compile time.** Rejected: the executed graph would no longer be derivable from stored data, and conditions remain adjacency-only.
- **Keep routing as a special task kind only.** Rejected: it mixes computation with orchestration and leaves the routing result unpersisted.
- **Adopt another dialect's trigger rules verbatim as the activation algebra.** Rejected as a compatibility promise. Names are reused where behavior matches, but skip propagation and branch interaction are defined by Badag.

