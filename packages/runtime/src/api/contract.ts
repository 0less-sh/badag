import { oc } from "@orpc/contract";
import type { RouterContractClient } from "@orpc/contract";
import { openapi } from "@orpc/openapi";
import { type } from "arktype";

import {
    dagDetailSchema,
    dagRunRecordSchema,
    dagSummarySchema,
    runViewSchema,
} from "./types.ts";

const dagKeyInput = type({ key: "string" });

const runIdInput = type({ id: "number.integer" });

const runSnapshotInput = type({
    "after?": "number.integer >= 0",
    id: "number.integer",
});

const createRunInput = type({
    "input?": "Record<string, unknown>",
    key: "string",
});

const listRunsInput = type({
    "dagKey?": "string",
    "limit?": "1 <= number.integer <= 200",
    "offset?": "number.integer >= 0",
});

const notFound = { NOT_FOUND: {} } as const;

/**
 * The runtime's public RPC and REST contract.
 *
 * Procedures are served under `/api`: RPC paths for typed clients and the
 * `openapi` metadata below for REST, the OpenAPI document, and Scalar.
 */
export const contract = oc.router({
    dags: {
        get: oc
            .meta(
                openapi({
                    method: "GET",
                    operationId: "getDag",
                    path: "/dags/{key}",
                    summary: "Get a registered DAG",
                    tags: ["dags"],
                })
            )
            .input(dagKeyInput)
            .output(dagDetailSchema)
            .errors(notFound),
        list: oc
            .meta(
                openapi({
                    method: "GET",
                    operationId: "listDags",
                    path: "/dags",
                    summary: "List registered DAGs",
                    tags: ["dags"],
                })
            )
            .output(dagSummarySchema.array()),
    },
    runs: {
        cancel: oc
            .meta(
                openapi({
                    method: "POST",
                    operationId: "cancelRun",
                    path: "/runs/{id}/cancel",
                    summary: "Cancel a running workflow",
                    tags: ["runs"],
                })
            )
            .input(runIdInput)
            .output(runViewSchema)
            .errors(notFound),
        create: oc
            .meta(
                openapi({
                    method: "POST",
                    operationId: "createRun",
                    path: "/dags/{key}/runs",
                    successStatus: 201,
                    summary: "Create and start a run",
                    tags: ["runs"],
                })
            )
            .input(createRunInput)
            .output(runViewSchema)
            .errors({
                INTERNAL_SERVER_ERROR: {
                    data: type({ runId: "number.integer" }),
                },
                ...notFound,
            }),
        get: oc
            .meta(
                openapi({
                    method: "GET",
                    operationId: "getRun",
                    path: "/runs/{id}",
                    summary: "Get a run and its workflow snapshot",
                    tags: ["runs"],
                })
            )
            .input(runSnapshotInput)
            .output(runViewSchema)
            .errors(notFound),
        list: oc
            .meta(
                openapi({
                    method: "GET",
                    operationId: "listRuns",
                    path: "/runs",
                    summary: "List recent runs",
                    tags: ["runs"],
                })
            )
            .input(listRunsInput)
            .output(dagRunRecordSchema.array()),
    },
});

/** A typed client for this contract. */
export type RuntimeClient<
    ClientContext extends Record<never, never> = Record<never, never>,
> = RouterContractClient<typeof contract, ClientContext>;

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
