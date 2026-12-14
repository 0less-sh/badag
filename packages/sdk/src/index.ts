// Graph types the engine's public contract references. They stay exported
// here so published consumers never need the private `@badag/core` package.
export type {
    BuiltDAG,
    GraphSpec,
    JsonObject,
    NodeContext,
    NodeLog,
} from "@badag/core";

export { dag } from "./dag";

export type {
    AirflowExpression,
    AirflowExpressionTag,
    DagDefinition,
    DagExpression,
    DagOptions,
} from "./dag";

export {
    compileDags,
    defineDag,
    getRegistry,
    installRegistry,
} from "./registry";

export type {
    DagBuilder,
    DagExport,
    DagMeta,
    DagRegistration,
    DagRegistry,
    DagSchedule,
    DagsInput,
    RegisteredDag,
} from "./registry/types";

// The Airflow dialect ships in this package: builder, presets, notation, keys,
// trigger rules, and graph checks.
export * from "./dialect";
