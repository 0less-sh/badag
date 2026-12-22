import { compileDags, installRegistry } from "@badag/sdk";
import type { DagsInput } from "@badag/sdk";
import { getDoStub, handlers } from "@cffn/cffn";

import { apiHandler, openApiHandler } from "./api/handler.ts";
import {
    authorizeRuntimeWebSocket,
    handleAuthRequest,
    resolveRequestSession,
} from "./auth/http.ts";
import type { AuthSession } from "./auth/types.ts";
import { AUTH_BASE_PATH, API_PREFIX } from "./constants.ts";
import { ensureMainMigrations } from "./db/main/migrate.ts";
import type { RuntimeEnv } from "./env.ts";
import { workflowNamespace } from "./runtime/namespace.ts";
import { runName, WorkflowOrchestrator } from "./runtime/orchestrator.ts";
import { runIdFromEventsPath } from "./stream/protocol.ts";
import { validateRegistry } from "./validate.ts";

const PUBLIC_DOCUMENTATION_PATHS = {
    [`${API_PREFIX}/docs`]: true,
    [`${API_PREFIX}/openapi.json`]: true,
} as const satisfies Readonly<Record<string, true>>;

/** The interface the starter Worker exports as its default handler. */
export type RuntimeHandler = ExportedHandler<RuntimeEnv>;

export interface RuntimeOptions {
    readonly dags: DagsInput;
}

/**
 * Compile the host's DAG registry, prove it can run, install it for the
 * statically exported Durable Objects, and return the Worker handler.
 */
export function runtime({ dags }: RuntimeOptions): RuntimeHandler {
    const registry = compileDags(dags);

    validateRegistry(registry);
    installRegistry(registry);

    return handlers<RuntimeEnv>({
        fetch: async (request, env, executionCtx) => {
            const { pathname } = new URL(request.url);

            // Auto-migrate: every runtime entrypoint that touches MAIN_DB runs
            // after pending migrations, including fresh production databases.
            await ensureMainMigrations(env.MAIN_DB);

            if (request.headers.get("Upgrade") === "websocket") {
                const runId = runIdFromEventsPath(pathname);

                if (runId === undefined) {
                    return Response.json(
                        { error: "Not found" },
                        { status: 404 }
                    );
                }

                const rejected = await authorizeRuntimeWebSocket(env, request);

                if (rejected !== null) {
                    return rejected;
                }

                const stub = getDoStub(
                    WorkflowOrchestrator,
                    workflowNamespace(executionCtx),
                    runName(runId)
                );

                return await stub.fetch(request);
            }

            if (
                pathname === AUTH_BASE_PATH ||
                pathname.startsWith(`${AUTH_BASE_PATH}/`)
            ) {
                return await handleAuthRequest(env, request);
            }

            if (
                pathname === API_PREFIX ||
                pathname.startsWith(`${API_PREFIX}/`)
            ) {
                let session: AuthSession | null = null;

                if (!Object.hasOwn(PUBLIC_DOCUMENTATION_PATHS, pathname)) {
                    const resolved = await resolveRequestSession(env, request);

                    if (!resolved.ok) {
                        return resolved.response;
                    }

                    ({ session } = resolved);
                }

                const context = { env, executionCtx, session };

                const rpc = await apiHandler.handle(request, {
                    context,
                    prefix: API_PREFIX,
                });

                if (rpc.matched) {
                    return rpc.response;
                }

                const rest = await openApiHandler.handle(request, {
                    context,
                    prefix: API_PREFIX,
                });

                if (rest.matched) {
                    return rest.response;
                }
            }

            return Response.json({ error: "Not found" }, { status: 404 });
        },
    });
}
