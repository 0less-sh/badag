import { oc } from "@orpc/contract";
import type { RouterContractClient } from "@orpc/contract";
import { openapi } from "@orpc/openapi";
import { type } from "arktype";

import {
    dagDetailSchema,
    dagRunRecordSchema,
    dagSummarySchema,
    runViewSchema,
    scheduleRecordSchema,
} from "./types.ts";

const dagKeyInput = type({ key: "string" });

const runIdInput = type({ id: "number.integer" });

const scheduleIdInput = type({ id: "number.integer" });

const runSnapshotInput = type({
    "after?": "number.integer >= 0",
    id: "number.integer",
});

const createRunInput = type({
    "input?": "Record<string, unknown>",
    key: "string",
});

const createScheduleInput = type({
    cron: "string",
    "input?": "Record<string, unknown>",
    key: "string",
    "timezone?": "string",
});

const listSchedulesInput = type({
    "dagKey?": "string",
});

const listRunsInput = type({
    "dagKey?": "string",
    "limit?": "1 <= number.integer <= 200",
    "offset?": "number.integer >= 0",
});

const badRequest = { BAD_REQUEST: {} } as const;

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
    schedules: {
        create: oc
            .meta(
                openapi({
                    method: "POST",
                    operationId: "createSchedule",
                    path: "/dags/{key}/schedules",
                    successStatus: 201,
                    summary: "Create a cron schedule for a DAG",
                    tags: ["schedules"],
                })
            )
            .input(createScheduleInput)
            .output(scheduleRecordSchema)
            .errors({
                INTERNAL_SERVER_ERROR: {
                    data: type({ scheduleId: "number.integer" }),
                },
                ...badRequest,
                ...notFound,
            }),
        delete: oc
            .meta(
                openapi({
                    method: "DELETE",
                    operationId: "deleteSchedule",
                    path: "/schedules/{id}",
                    summary: "Delete a cron schedule",
                    tags: ["schedules"],
                })
            )
            .input(scheduleIdInput)
            .output(scheduleRecordSchema)
            .errors(notFound),
        list: oc
            .meta(
                openapi({
                    method: "GET",
                    operationId: "listSchedules",
                    path: "/schedules",
                    summary: "List cron schedules",
                    tags: ["schedules"],
                })
            )
            .input(listSchedulesInput)
            .output(scheduleRecordSchema.array()),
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
    ScheduleRecord,
    WorkflowEvent,
    WorkflowNode,
    WorkflowRun,
    WorkflowSnapshot,
} from "./types.ts";

export type { GraphSpec } from "@badag/sdk";
