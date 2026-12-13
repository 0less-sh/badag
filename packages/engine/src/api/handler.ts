import { experimental_ArkTypeToJsonSchemaConverter } from "@orpc/arktype";
import { SmartCoercionPlugin } from "@orpc/json-schema";
import { OpenAPIHandler } from "@orpc/openapi/fetch";
import { OpenAPIReferencePlugin } from "@orpc/openapi/plugins";
import { RPCHandler } from "@orpc/server/fetch";

import { apiRouter } from "./router.ts";

const schemaConverters = [new experimental_ArkTypeToJsonSchemaConverter()];

const openApiReference = new OpenAPIReferencePlugin({
    schemaConverters,
    docsPath: "/docs",
    docsTitle: "Badag Engine API",
    specGenerateOptions: {
        info: {
            description:
                "Headless DAG engine: DAG catalog, run orchestration, and workflow snapshots.",
            title: "Badag Engine API",
            version: "0.0.0",
        },
    },
    specPath: "/openapi.json",
});

/** RPC handler used by typed `@orpc/client` clients. */
export const apiHandler = new RPCHandler(apiRouter);

/** REST handler and Scalar docs for the same contract. */
export const openApiHandler = new OpenAPIHandler(apiRouter, {
    plugins: [openApiReference, new SmartCoercionPlugin({ schemaConverters })],
});
