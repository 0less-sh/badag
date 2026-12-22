import { bindings, defineWorker, exports } from "cf/config";

// Keep these literals local to the config entrypoint. The Cloudflare Vite
// plugin adds every module imported by `cloudflare.config.ts` to `server.fs.deny`;
// sharing a module with the Worker runtime would make the runtime import it
// from a denied file in dev. `config.test.ts` asserts these values match
// `constants.ts`.
const MAIN_DB_BINDING = "MAIN_DB";
const BADAG_SETUP_KEY_BINDING = "BADAG_SETUP_KEY";
const BETTER_AUTH_SECRET_BINDING = "BETTER_AUTH_SECRET";
const ORCHESTRATOR_EXPORT = "WorkflowOrchestrator";
const SCHEDULER_EXPORT = "Scheduler";

export interface BadagWorkerOptions {
    readonly name: string;
    readonly entrypoint: Record<string, unknown>;
    readonly mode?: string;
    readonly databaseName?: string;
    readonly databaseId?: string;
    readonly localDatabaseId?: string;
    readonly compatibilityDate?: string;
    readonly compatibilityFlags?: readonly string[];
}

const DEFAULT_COMPATIBILITY_DATE = "2026-11-27";
const LOCAL_DATABASE_ID = "00000000-0000-4000-8000-000000000000";

const databaseBinding = (options: BadagWorkerOptions) => {
    const name = options.databaseName ?? `${options.name}-main`;

    if (options.databaseId !== undefined) {
        return bindings.d1({ id: options.databaseId, name });
    }

    if (options.mode === "production") {
        return bindings.d1({ name });
    }

    return bindings.d1({
        id: options.localDatabaseId ?? LOCAL_DATABASE_ID,
        name,
    });
};

/**
 * Build the Worker config the runtime needs.
 *
 * The host owns its routes, domains, assets, and extra bindings; this helper
 * only fills the runtime contract: D1 and the DO export.
 */
export function badagWorker(options: BadagWorkerOptions) {
    const compatibilityDate =
        options.compatibilityDate ?? DEFAULT_COMPATIBILITY_DATE;

    const flags = [
        ...(compatibilityDate < "2025-11-17" ? ["enable_ctx_exports"] : []),
        ...(options.compatibilityFlags ?? []),
    ].filter((flag, index, all) => all.indexOf(flag) === index);

    return defineWorker({
        compatibilityDate,
        compatibilityFlags: flags,
        entrypoint: options.entrypoint,
        env: {
            [MAIN_DB_BINDING]: databaseBinding(options),
            [BADAG_SETUP_KEY_BINDING]: bindings.secret(),
            [BETTER_AUTH_SECRET_BINDING]: bindings.secret(),
        },
        exports: {
            [ORCHESTRATOR_EXPORT]: exports.durableObject({
                storage: "sqlite",
            }),
            [SCHEDULER_EXPORT]: exports.durableObject({
                storage: "sqlite",
            }),
        },
        name: options.name,
    });
}
