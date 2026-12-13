import { compileDags, installRegistry } from "@badag/sdk";
import type { DagsInput } from "@badag/sdk";
import { handlers } from "@cffn/cffn";

import { apiHandler, openApiHandler } from "./api/handler.ts";
import { API_PREFIX } from "./constants.ts";
import type { EngineEnv } from "./env.ts";
import { validateRegistry } from "./validate.ts";

/** The interface the starter Worker exports as its default handler. */
export type EngineHandler = ExportedHandler<EngineEnv>;

export interface EngineOptions {
    readonly dags: DagsInput;
}

/**
 * Compile the host's DAG registry, prove it can run, install it for the
 * statically exported Durable Objects, and return the Worker handler.
 */
export function engine({ dags }: EngineOptions): EngineHandler {
    const registry = compileDags(dags);

    validateRegistry(registry);
    installRegistry(registry);

    return handlers<EngineEnv>({
        fetch: async (request, env, executionCtx) => {
            const { pathname } = new URL(request.url);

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
