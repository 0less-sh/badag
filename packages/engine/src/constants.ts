/** Public names shared by the runtime, the config helper, and the host entry. */
export const API_PREFIX = "/api";
export const UI_PREFIX = "/_badag";
export const UI_INDEX = `${UI_PREFIX}/index.html`;

export const MAIN_DB_BINDING = "MAIN_DB";
export const ASSETS_BINDING = "ASSETS";

/**
 * Durable Object export names are namespace identities. Renaming one is a
 * namespace migration, not a code refactor. Keep these values stable.
 */
export const ORCHESTRATOR_EXPORT = "WorkflowOrchestrator";
