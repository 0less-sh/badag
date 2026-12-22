# Graph checks report findings instead of throwing

**Status**: Accepted. Amended by [ADR 0010](0010-graph-spec-and-implementations-are-separate-channels.md) and [ADR 0011](0011-graph-model-is-task-agnostic.md): checks are pure functions over a spec composed from a structural layer and a dialect layer.

Wiring methods and the DAG builder throw on malformed graphs. Checks are separate read-only passes that return findings rather than throwing on the first problem. Structural checks cover the graph layer; dialect checks cover dialect vocabulary; the dialect's `check` composes both.

A caller asking "is this graph fit to execute, and if not, what is wrong" cannot use a throwing API: the first error hides the rest, and catching an error to inspect its message string is not a contract. A list is. Each finding carries a `code` from a closed set, the `subjects` involved, and a message.

## Consequences

- Duplicate node keys, unknown edge endpoints, self edges, and cycles are structural findings. They are unreachable through valid builder mutations, but `checkSpec` remains the trust boundary for a spec loaded from storage or built by hand.
- Dialect findings are reachable through the public factories with no wiring step: a branch may declare a repeated label, an empty label, a label with no outgoing edge, or a branch edge may carry an undeclared label; a labeled edge may not match its target's key; a DAG id or node key may break the key convention; and a trigger may target its own DAG. These checks are why "declare now, wire later" is safe.
- A self edge is reported as `self-edge`, never additionally as `cycle`.
- Each distinct cycle is reported once, at the back edge that closes it. A depth-first walk that closes a node after exploring it finds separate cycles sharing a node without a deduplication pass.
- Edge endpoints that are unknown are reported but not traversed, so one graph's problems do not leak into another's.
- The involved values are called `subjects`, not nodes, because findings name node keys, route labels, or DAG ids.
- Checks take the spec, not the builder, and are pure: a spec built in memory and one loaded from storage cross the same seam.

## Considered options

- **Throw on the first finding**, matching the mutating methods. Rejected: it makes the check useless for "what is wrong" questions.
- **Return a boolean.** Rejected: no structured reason and no way to report several problems.
- **Fold checks into ordering or serialization.** Rejected: those are used on graphs expected to be valid, and making them failable changes their meaning.
- **A static check on an unregistered snapshot.** The spec-shaped `checkSpec` and `checkDialect` functions already accept plain data, so this is covered.

