import { oc } from "@orpc/contract";
import type { ContractRouterClient } from "@orpc/contract";
import { type } from "arktype";

import {
    dagDetailSchema,
    dagRunRecordSchema,
    dagSummarySchema,
    runViewSchema,
} from "./types.ts";

const dagKeyInput = type({ key: "string" });

const runIdInput = type({ id: "number.integer" });

const createRunInput = type({
    "input?": "Record<string, unknown>",
    key: "string",
});

const listRunsInput = type({ "dagKey?": "string" });

const notFound = { NOT_FOUND: {} } as const;

/**
 * The engine's public RPC and REST contract.
 *
 * Procedures are served under `/api`: RPC paths for typed clients and the
 * route metadata below for OpenAPI and Scalar.
 */
export const contract = oc.router({
    dags: {
        get: oc
            .route({
                method: "GET",
                operationId: "getDag",
                path: "/dags/{key}",
                summary: "Get a registered DAG",
                tags: ["dags"],
            })
            .input(dagKeyInput)
            .output(dagDetailSchema)
            .errors(notFound),
        list: oc
            .route({
                method: "GET",
                operationId: "listDags",
                path: "/dags",
                summary: "List registered DAGs",
                tags: ["dags"],
            })
            .output(dagSummarySchema.array()),
    },
    runs: {
        cancel: oc
            .route({
                method: "POST",
                operationId: "cancelRun",
                path: "/runs/{id}/cancel",
                summary: "Cancel a running workflow",
                tags: ["runs"],
            })
            .input(runIdInput)
            .output(runViewSchema)
            .errors(notFound),
        create: oc
            .route({
                method: "POST",
                operationId: "createRun",
                path: "/dags/{key}/runs",
                successStatus: 201,
                summary: "Create and start a run",
                tags: ["runs"],
            })
            .input(createRunInput)
            .output(runViewSchema)
            .errors({
                INTERNAL_SERVER_ERROR: {
                    data: type({ runId: "number.integer" }),
                },
                ...notFound,
            }),
        get: oc
            .route({
                method: "GET",
                operationId: "getRun",
                path: "/runs/{id}",
                summary: "Get a run and its workflow snapshot",
                tags: ["runs"],
            })
            .input(runIdInput)
            .output(runViewSchema)
            .errors(notFound),
        list: oc
            .route({
                method: "GET",
                operationId: "listRuns",
                path: "/runs",
                summary: "List recent runs",
                tags: ["runs"],
            })
            .input(listRunsInput)
            .output(dagRunRecordSchema.array()),
    },
});

/** A typed client for this contract. */
export type EngineClient<
    ClientContext extends Record<never, never> = Record<never, never>,
> = ContractRouterClient<typeof contract, ClientContext>;

export type {
    DagDetail,
    DagRunRecord,
    DagSummary,
    RunView,
    WorkflowEvent,
    WorkflowNode,
    WorkflowRun,
    WorkflowSnapshot,
} from "./types.ts";

export type { DagSchedule, GraphSpec } from "@badag/sdk";
