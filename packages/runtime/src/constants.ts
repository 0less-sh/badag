/** Public names shared by the runtime, the config helper, and the host entry. */
export const API_PREFIX = "/api";

/** Better Auth handler mount point under `API_PREFIX`. */
export const AUTH_BASE_PATH = `${API_PREFIX}/auth`;

export const MAIN_DB_BINDING = "MAIN_DB";

/** One-time key that authorizes the first-run setup endpoint. */
export const BADAG_SETUP_KEY_BINDING = "BADAG_SETUP_KEY";

/** Better Auth signing secret. */
export const BETTER_AUTH_SECRET_BINDING = "BETTER_AUTH_SECRET";

/** Local D1 migration bookkeeping table, compatible with Wrangler and cf. */
export const D1_MIGRATIONS_TABLE = "d1_migrations";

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
