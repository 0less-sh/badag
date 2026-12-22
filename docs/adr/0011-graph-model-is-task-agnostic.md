# The graph model is task-agnostic; dialect vocabulary is separate

**Status**: Accepted. Package layering amended by [ADR 0014](0014-core-is-one-package.md).

The graph layer has no dialect vocabulary. Node roles are three: **compute**, **router**, and **waiter**. The dialect's six presets are configuration over those roles, not core categories.

## Context

Putting dialect conventions in the task-independent model makes core ship executor instructions it cannot execute: key conventions, trigger-rule names, notation, branch routing, and preset-specific fields. It also couples the graph model to one syntax and one set of presets.

## Decision

- `@badag/core` owns the task-agnostic graph layer and the node-definition layer over it. The graph layer has no key convention beyond a non-empty key, no kind enum, no trigger rules, and no notation. Node definitions carry a key, an open type, open JSON config, and an optional implementation; the node key joins the two channels.
- Structural findings are four codes: duplicate node, unknown node, self edge, cycle. Dialect findings are separate and composed by the caller.
- Key conventions, six presets, trigger rule names, wiring notation, and branch routing live in the dialect in `@badag/sdk`.
- The runtime interprets only the shared node config contract (`role`, `triggerRule`, `retries`) and the preset types it implements; it never imports dialect internals.
- **Node role** replaces task kind. Presets fix a role: `branch` and `shortCircuit` are routers; `sensor` and `delay` are waiters; `task` and `trigger` are compute nodes, with `trigger` routed to its own waiter path by type.

## Consequences

- Core stops shipping executor instructions it cannot execute.
- New constructs (`switch`, `gate`, `join`, `wait`) are configuration over an existing role rather than new core types.
- Defining DAGs keeps the same public `@badag/sdk` surface.
- Graph checks and dialect findings stay separate, so another dialect can reuse the graph layer with its own findings.

## Considered options

- **Keep dialect rules in core.** Rejected: it keeps executor semantics in the graph model, which is the defect being removed.
- **Put the dialect in its own package.** Rejected in [ADR 0014](0014-core-is-one-package.md): there is one definition syntax, so a separate package adds manifests without a consumer.

