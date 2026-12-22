# Bitshift notation is runtime-validated

**Status**: Accepted. The notation lives in the dialect since [ADR 0011](0011-graph-model-is-task-agnostic.md); route labels are derived from target keys since [ADR 0017](0017-route-labels-are-node-keys.md).

`DialectDAG.parse` accepts bitshift wiring as a tagged template — `dag.parse`${a} >> ${b} >> ${c}`` — and validates the wiring at runtime instead of at compile time. TypeScript infers the interpolated operands, but never the literal template segments that hold the operators, so the operator sequence and edge direction are invisible to the type system. Operands are still typed: each interpolation must be a node definition or a flat list of node definitions.

## Consequences

- The operators are readable at runtime only; the graph builder rejects unrecognized operators, leading or trailing text, nested lists, empty lists, newlines, self edges, cycles, unknown endpoints, and duplicate definitions transactionally.
- A rejected expression leaves the DAG unchanged.
- `parse` registers the nodes named in the expression and returns the same builder, so calls chain. Repeating an already registered identical definition is allowed; a conflicting definition throws.
- An edge out of a router takes its target's node key as its route label; every other edge is unlabeled.
- The notation is one expression per call. A newline is an error rather than a statement separator, keeping the grammar to a single left-associative operator chain.
- The parser is a pure function (`parseNotation`) that takes a DAG id, the template segments, and the operands, and returns steps plus the flattened operand list. The builder feeds those into the same registration and edge path as its method API, so the notation cannot drift from it.
- Wiring steps are applied independently rather than as consecutive wiring sets, because `a >> b << c` produces two steps that share no direction.

## Considered options

- **Recover operators by stringifying the raw template** with `String.raw` and `new Function`, or by requiring operators as interpolated values (`${">>"}`). Rejected: the first is not type-safe and breaks under minification; the second destroys the bitshift syntax that motivates the feature.
- **A second, fully static builder** (`dag.wire(a).to([b, c])`) shipped alongside `parse`. Rejected as a second API surface for the same wiring.
- **Allow multi-expression templates separated by newlines.** Rejected: one call per expression keeps the grammar and error messages simple.

