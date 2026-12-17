import type { DoContext } from "@cffn/cffn";
import type { DrizzleSqliteDODatabase } from "drizzle-orm/durable-sqlite";

import type { schema } from "../db/orchestrator/index.ts";
import type { RuntimeEnv } from "../env.ts";

/** The subset of a DO namespace the runtime needs. */
export interface WorkflowNamespace {
    readonly idFromName: (name: string) => DurableObjectId;
    readonly get: (id: DurableObjectId) => unknown;
}

/**
 * Read the same-Worker orchestrator export.
 *
 * `ctx.exports` only contains classes declared in the Worker's `exports`
 * config. The error here is intentional: a missing export is a deployment
 * configuration bug, not a recoverable runtime state.
 */
export const workflowNamespace = (host: {
    readonly exports?: unknown;
}): WorkflowNamespace => {
    // SAFETY: the Worker config is the only producer of this record, and only
    // the named DO export is read.
    const namespace = (
        host.exports as
            | { readonly WorkflowOrchestrator?: WorkflowNamespace }
            | undefined
    )?.WorkflowOrchestrator;

    if (namespace === undefined) {
        throw new Error(
            'WorkflowOrchestrator is not exported. Add `export * from "@badag/runtime/exports"` to the Worker entrypoint and declare it in the Worker config.'
        );
    }

    return namespace;
};

/** Serializes work inside the object: storage has one writer at a time. */
export type Exclusive = <Result>(
    work: () => Promise<Result>
) => Promise<Result>;

export interface OrchestratorVars {
    readonly db: DrizzleSqliteDODatabase<typeof schema>;
    readonly exclusive: Exclusive;
}

export type OrchestratorContext = DoContext<RuntimeEnv, OrchestratorVars>;
