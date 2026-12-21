/** Public names shared by the runtime, the config helper, and the host entry. */
export const API_PREFIX = "/api";

export const MAIN_DB_BINDING = "MAIN_DB";

/** Version advertised by the OpenAPI document. Bump with the package. */
export const RUNTIME_VERSION = "0.0.0";

/**
 * Durable Object export names are namespace identities. Renaming one is a
 * namespace migration, not a code refactor. Keep these values stable.
 */
export const ORCHESTRATOR_EXPORT = "WorkflowOrchestrator";

export const SCHEDULER_EXPORT = "Scheduler";

/** Name of the singleton Scheduler Durable Object. */
export const SCHEDULER_NAME = "scheduler";
