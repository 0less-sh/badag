import { ArkTypeToJsonSchemaConverter } from "@orpc/arktype";
import { SmartCoercionHandlerPlugin } from "@orpc/json-schema";
import { OpenAPIGenerator } from "@orpc/openapi";
import type { OpenAPIDocument } from "@orpc/openapi";
import { OpenAPIHandler } from "@orpc/openapi/fetch";
import { OpenAPIReferenceHandlerPlugin } from "@orpc/openapi/plugins";
import { RPCHandler } from "@orpc/server/fetch";

import { API_PREFIX, RUNTIME_VERSION } from "../constants.ts";
import { contract } from "./contract.ts";
import { apiRouter } from "./router.ts";

const converters = [new ArkTypeToJsonSchemaConverter()];

const generator = new OpenAPIGenerator({ converters });

// The contract is static, so the document is generated once and reused.
let generated: Promise<OpenAPIDocument<"3.2.0">> | undefined;

const generateDocument = (): Promise<OpenAPIDocument<"3.2.0">> =>
    generator.generate(contract, {
        base: {
            info: {
                description:
                    "Headless DAG runtime: DAG catalog, run orchestration, and workflow snapshots.",
                title: "Badag Runtime API",
                version: RUNTIME_VERSION,
            },
            servers: [{ url: API_PREFIX }],
        },
    });

const openApiSpec = () => {
    generated ??= generateDocument();

    return generated;
};

const openApiReference = new OpenAPIReferenceHandlerPlugin({
    docsPath: "/docs",
    docsTitle: "Badag Runtime API",
    spec: openApiSpec,
    specPath: "/openapi.json",
});

/** RPC handler used by typed `@orpc/client` clients. */
export const apiHandler = new RPCHandler(apiRouter);

/** REST handler and Scalar docs for the same contract. */
export const openApiHandler = new OpenAPIHandler(apiRouter, {
    plugins: [openApiReference, new SmartCoercionHandlerPlugin({ converters })],
});
