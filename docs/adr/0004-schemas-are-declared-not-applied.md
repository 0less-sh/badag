# Schemas are declared, never applied

**Status**: Accepted. Amended by [ADR 0010](0010-graph-spec-and-implementations-are-separate-channels.md) and [ADR 0016](0016-node-callbacks-receive-no-payload.md): only output schemas remain, and they live on implementations rather than in the spec.

A task preset accepts an optional output Standard Schema. A schema constrains and types what a callback may return, but neither the SDK nor the runtime applies it to a produced value. The SDK stores the schema on the implementation; the graph spec omits it, and the runtime stores whatever value the callback returns.

## Consequences

- The produced value is typed but unverified at runtime. A consumer that assumes an output was validated will read malformed data.
- Validation may be asynchronous. Standard Schema's `validate` returns `Result | Promise<Result>`, while registration and factory construction are synchronous.
- Schema transforms change the value; a future validator would have to pass the schema's output onward, not its input.
- Schemas are excluded from the spec and revision. A spec loaded from storage cannot reconstitute validation; implementations are build-local.
- Presets with fixed produced values (`sensor`, `delay`, `branch`, `shortCircuit`, `trigger`) describe those values at the type level only; no schema object is created for them.

## Considered options

- **Validate at registration.** Rejected: registration is synchronous and no value exists yet.
- **Validate inside the preset factories.** Rejected: the produced value does not exist until execution.
- **Wrap callbacks so the SDK validates the result.** Rejected: that makes the SDK the executor and forces its costs onto every host.
- **Validate in the runtime.** Rejected for now: the runtime executes the implementation but no consumer has asked for output validation, and adding it would make node failure depend on a schema the definition surface treats as optional typing.

## Revisit triggers

- A runtime consumer needs output validation as a contract, not just a type.
- The runtime needs to feed produced values into another node and must establish a value contract.

