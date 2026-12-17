// Graph types the runtime's public contract references. They stay exported
// here so published consumers never need the private `@badag/core` package.
export type {
    BuiltDAG,
    GraphSpec,
    JsonObject,
    NodeContext,
    NodeLog,
} from "@badag/core";

export { compileDags, getRegistry, installRegistry } from "./registry";

export type {
    DagBuilder,
    DagExport,
    DagMeta,
    DagRegistry,
    DagSchedule,
    DagsInput,
    RegisteredDag,
} from "./registry/types";

// The dialect ships in this package: builder, presets, notation, keys, trigger
// rules, and graph checks.
export * from "./dialect";
