# Node callbacks receive no payload

**Status**: Accepted.

The definition layer types only the value a node produces. A callback receives the node's declared key and a synchronous `log` function — no payload. Input schemas, named inputs, `ctx.payload`, and the corresponding helpers and findings are absent.

## Context

An edge is readiness and route activation ([ADR 0012](0012-routing-is-route-selection-plus-activation-policy.md)), not a data channel, and the SDK defines no payload assembly contract. Because schemas are never applied ([ADR 0004](0004-schemas-are-declared-not-applied.md)), input typing was an unverified guess about a value the SDK does not construct. It also made every preset and callback generic over a payload that does not exist in this stack.

## Decision

- `NodeContext` carries the node's declared key and `log`.
- `Implementation` carries the callback and the optional output schema.
- `defineNode` and every preset accept no `input` or `inputs`; `output` remains on the task preset.
- Input schema types, `unknown-input-source`, and `invalid-declared-input` are removed.
- `checkDialect` and the persisted dialect config drop declared input names.

## Consequences

- Callbacks type only what they return; they must narrow any runtime-supplied data themselves.
- The runtime has no payload contract; produced values are stored as node output and the run output, not passed through edges.
- Removing `ctx.payload` was breaking for callbacks that read it.
- Adding a payload contract later is a runtime decision with its own context type.

## Considered options

- **Keep `input` as an untyped `unknown` payload.** Rejected: it preserves a property nothing supplies and forces every callback to narrow it.
- **Keep only named `inputs`.** Rejected: it still guesses a runtime assembly contract and adds config vocabulary for it.
- **Move payload typing to the runtime.** No runtime payload contract existed when this decision was made, and the current runtime still does not assemble one.

## Revisit triggers

- The runtime defines how payloads are assembled from upstream outputs; that contract should introduce its own context type.
- A dialect needs declared input names for scheduling rather than typing.

