import { compileDags, installRegistry } from "@badag/sdk";
import type { DagsInput } from "@badag/sdk";
import { getDoStub, handlers } from "@cffn/cffn";

import { apiHandler, openApiHandler } from "./api/handler.ts";
import { API_PREFIX } from "./constants.ts";
import type { RuntimeEnv } from "./env.ts";
import { workflowNamespace } from "./runtime/namespace.ts";
import { runName, WorkflowOrchestrator } from "./runtime/orchestrator.ts";
import { runIdFromEventsPath } from "./stream/protocol.ts";
import { validateRegistry } from "./validate.ts";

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

            if (request.headers.get("Upgrade") === "websocket") {
                const runId = runIdFromEventsPath(pathname);

                if (runId === undefined) {
                    return Response.json(
                        { error: "Not found" },
                        { status: 404 }
                    );
                }

                const stub = getDoStub(
                    WorkflowOrchestrator,
                    workflowNamespace(executionCtx),
                    runName(runId)
                );

                return await stub.fetch(request);
            }

            if (
                pathname === API_PREFIX ||
                pathname.startsWith(`${API_PREFIX}/`)
            ) {
                const rpc = await apiHandler.handle(request, {
                    context: { env, executionCtx },
                    prefix: API_PREFIX,
                });

                if (rpc.matched) {
                    return rpc.response;
                }

                const rest = await openApiHandler.handle(request, {
                    context: { env, executionCtx },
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
