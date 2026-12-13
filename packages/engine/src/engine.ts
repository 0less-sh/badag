import { handlers } from "@cffn/cffn";

import { API_PREFIX, UI_INDEX, UI_PREFIX } from "./constants.ts";
import type { EngineEnv } from "./env.ts";
import { createApiApp } from "./http/app.ts";
import { compileDags, installRegistry } from "./registry/index.ts";
import type { DagsInput } from "./registry/types.ts";

/** The interface the starter Worker exports as its default handler. */
export type EngineHandler = ExportedHandler<EngineEnv>;

export interface EngineOptions {
    readonly dags: DagsInput;
}

/**
 * Compile the host's DAG registry, install it for the statically exported
 * Durable Objects, and return the Worker handler.
 */
export function engine({ dags }: EngineOptions): EngineHandler {
    const registry = compileDags(dags);

    installRegistry(registry);

    const app = createApiApp();

    return handlers<EngineEnv>({
        fetch: async (request, env, ctx) => {
            const url = new URL(request.url);

            if (
                url.pathname === API_PREFIX ||
                url.pathname.startsWith(`${API_PREFIX}/`)
            ) {
                return app.fetch(request, env, ctx);
            }

            if (url.pathname === "/") {
                return Response.redirect(
                    new URL(`${UI_PREFIX}/`, url).toString(),
                    302
                );
            }

            if (url.pathname === UI_PREFIX) {
                return Response.redirect(
                    new URL(`${UI_PREFIX}/`, url).toString(),
                    302
                );
            }

            if (
                url.pathname.startsWith(`${UI_PREFIX}/`) &&
                request.headers.get("sec-fetch-mode") === "navigate"
            ) {
                const shell = new URL(UI_INDEX, request.url);

                return env.ASSETS.fetch(new Request(shell, request));
            }

            return env.ASSETS.fetch(request);
        },
    });
}
