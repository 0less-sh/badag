# The runtime reads roles, policies, and retries from node config

**Status**: Accepted

A node's execution contract lives in its config, not in a new spec field. The runtime interprets exactly three keys — `role`, `triggerRule`, and `retries` — and treats every other config entry as opaque. `role` is `compute` (the default), `router`, or `waiter`; `triggerRule` is an activation-policy name defaulting to `all_success`; `retries` is a non-negative integer defaulting to `0`.

## Context

ADR 0011 established three node roles, and ADR 0012 made routing a runtime concern over labeled edges and activation policies. `GraphSpec` v1 was frozen with nodes of `{ key, type, config }`, so there is no dedicated role field, and `type` is deliberately free-form: the graph layer does not know what `branch` or `sensor` means. The runtime still has to distinguish a router from ordinary work before it can interpret a result.

## Decision

- `config.role` selects the execution path. A missing role means compute; an unknown role fails that node.
- `config.triggerRule` selects the activation policy. A missing policy means `all_success`; an unknown policy fails that node.
- `config.retries` bounds sequential retries. Invalid values fail that node.
- Policy names are the dialect's trigger-rule strings; the graph layer stores the string and never switches on it.
- A router returns labels or explicit node keys; that selection algebra is ADR 0012's, not a config key.
- The runtime special-cases the dialect's waiter-like preset types (`delay`, `sensor`, `trigger`) by `type` before consulting `role`; all other nodes dispatch by `role`. The graph layer still never reads `type`.
- A node-level config problem fails the node and lets the rest of the run continue when a run is advanced directly from stored state. The runtime's registration pass rejects those configs at startup instead (see below).

## Consequences

- Adding a role or a policy does not change `GraphSpec`, so no spec version bump and no fixture churn.
- A custom node type becomes a router by setting `config.role`; custom types need no runtime change. The three built-in waiter-like types are recognized by type so they can run without an implementation callback.
- The contract is persisted with the graph and travels to the runtime without a side channel, which is what a replay from storage requires.
- The dialect's factories validate the values they set. The runtime additionally rejects unknown `role`, `triggerRule`, and `retries` values at registration (`validateRegistry`), so a Worker with such a DAG never starts; a spec loaded from storage that bypasses registration still fails its node at runtime.
- The runtime's role handling stays small: compute and waiter are both "await the implementation", and only the router interprets its result as a route selection.

## Considered options

- **Add `role` to `GraphNode`.** Rejected: it changes `GraphSpec` v1 and every golden fixture, couples the graph layer to execution semantics, and forces every producer to supply a field the graph never reads.
- **Derive the role from `type`.** Rejected: the runtime would need to know the dialect's six preset names, and a custom type could not become a router without a runtime change.
- **Pass a separate `roles` map to `run`.** Rejected: a spec loaded from storage would stop being self-describing, and the map would duplicate data the config already carries.
- **Put retries in a runtime option rather than config.** Rejected: retries are per node, not per run.
