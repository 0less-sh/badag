import { ArkTypeToJsonSchemaConverter } from "@orpc/arktype";
import { SmartCoercionHandlerPlugin } from "@orpc/json-schema";
import { OpenAPIGenerator } from "@orpc/openapi";
import { OpenAPIHandler } from "@orpc/openapi/fetch";
import { OpenAPIReferenceHandlerPlugin } from "@orpc/openapi/plugins";
import { RPCHandler } from "@orpc/server/fetch";

import { contract } from "./contract.ts";
import { apiRouter } from "./router.ts";

const converters = [new ArkTypeToJsonSchemaConverter()];

const generator = new OpenAPIGenerator({ converters });

const openApiReference = new OpenAPIReferenceHandlerPlugin({
    docsPath: "/docs",
    docsTitle: "Badag Engine API",
    spec: () =>
        generator.generate(contract, {
            base: {
                info: {
                    description:
                        "Headless DAG engine: DAG catalog, run orchestration, and workflow snapshots.",
                    title: "Badag Engine API",
                    version: "0.0.0",
                },
            },
        }),
    specPath: "/openapi.json",
});

/** RPC handler used by typed `@orpc/client` clients. */
export const apiHandler = new RPCHandler(apiRouter);

/** REST handler and Scalar docs for the same contract. */
export const openApiHandler = new OpenAPIHandler(apiRouter, {
    plugins: [openApiReference, new SmartCoercionHandlerPlugin({ converters })],
});
