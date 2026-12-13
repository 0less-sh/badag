import { type } from "arktype";

import {
    LIST_DAG_RUN_STATUS,
    LIST_DAG_RUN_TRIGGER,
} from "../db/main/constants.ts";
import {
    LIST_EVENT_TYPE,
    LIST_NODE_STATUS,
    LIST_RUN_STATUS,
} from "../db/orchestrator/constants.ts";

const jsonObject = type("Record<string, unknown>");

const nullableDate = type("Date | null");

const nullableInteger = type("number.integer | null");

const nullableString = type("string | null");

const finding = type({
    code: "string",
    message: "string",
    subjects: "string[]",
});

const dagSchedule = type({
    "catchUp?": type.enumerated("skip", "latest", "all"),
    cron: "string",
    "input?": jsonObject,
    "timezone?": "string",
});

const scheduleValue = dagSchedule.or(dagSchedule.array());

const graphNode = type({
    config: jsonObject,
    key: "string",
    type: "string",
});

const graphEdge = type({
    from: "string",
    "label?": "string",
    to: "string",
});

const graphSpec = type({
    edges: graphEdge.array(),
    key: "string",
    nodes: graphNode.array(),
    revision: "string",
    specVersion: type.unit(1),
});

/** One runnable DAG, without its full spec. */
export const dagSummarySchema = type({
    description: "string",
    edges: "number.integer",
    findings: finding.array(),
    key: "string",
    nodes: "number.integer",
    revision: "string",
    "schedule?": scheduleValue,
});

/** One runnable DAG plus its compiled spec. */
export const dagDetailSchema = type({
    description: "string",
    findings: finding.array(),
    key: "string",
    "schedule?": scheduleValue,
    spec: graphSpec,
});

/** One catalog run joined with its DAG metadata. */
export const dagRunRecordSchema = type({
    createdAt: "Date",
    dagId: "number.integer",
    dagKey: "string",
    depth: "number.integer",
    description: nullableString,
    error: nullableString,
    finishedAt: nullableDate,
    id: "number.integer",
    input: jsonObject.or("null"),
    output: jsonObject.or("null"),
    parentDagRunId: nullableInteger,
    parentTaskKey: nullableString,
    revisionId: nullableInteger,
    runKey: nullableString,
    startedAt: nullableDate,
    status: type.enumerated(...LIST_DAG_RUN_STATUS),
    triggerType: type.enumerated(...LIST_DAG_RUN_TRIGGER),
    updatedAt: "Date",
});

const workflowRun = type({
    createdAt: "Date",
    dagKey: "string",
    error: nullableString,
    finishedAt: nullableDate,
    id: "number.integer",
    input: jsonObject.or("null"),
    output: "unknown",
    revision: "string",
    startedAt: nullableDate,
    status: type.enumerated(...LIST_RUN_STATUS),
    updatedAt: "Date",
});

const workflowNode = type({
    attempt: "number.integer",
    config: jsonObject,
    createdAt: "Date",
    error: nullableString,
    finishedAt: nullableDate,
    key: "string",
    output: "unknown",
    position: "number.integer",
    reason: nullableString,
    retries: "number.integer",
    role: "string",
    routes: "string[]",
    startedAt: nullableDate,
    status: type.enumerated(...LIST_NODE_STATUS),
    targeted: "boolean",
    triggerRule: "string",
    type: "string",
    updatedAt: "Date",
    wakeAt: nullableDate,
});

const workflowEvent = type({
    attempt: nullableInteger,
    createdAt: "Date",
    data: jsonObject.or("null"),
    id: "number.integer",
    nodeKey: nullableString,
    type: type.enumerated(...LIST_EVENT_TYPE),
});

/** The orchestrator's full snapshot for one run. */
export const workflowSnapshotSchema = type({
    events: workflowEvent.array(),
    nodes: workflowNode.array(),
    run: workflowRun,
});

/** A catalog run plus the orchestrator snapshot, when one exists. */
export const runViewSchema = type({
    run: dagRunRecordSchema,
    workflow: workflowSnapshotSchema.or("null"),
});

export type DagDetail = typeof dagDetailSchema.infer;

export type DagRunRecord = typeof dagRunRecordSchema.infer;

export type DagSummary = typeof dagSummarySchema.infer;

export type RunView = typeof runViewSchema.infer;

export type WorkflowEvent = typeof workflowEvent.infer;

export type WorkflowNode = typeof workflowNode.infer;

export type WorkflowRun = typeof workflowRun.infer;

export type WorkflowSnapshot = typeof workflowSnapshotSchema.infer;
