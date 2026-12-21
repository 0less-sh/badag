import type {
    WorkflowEvent,
    WorkflowNode,
    WorkflowRun,
} from "@badag/runtime/contract";
import type {
    RunStreamMessage,
    StreamSnapshot,
} from "@badag/runtime/stream/protocol";

export type RunStreamEvent = Extract<
    RunStreamMessage,
    { type: "event" }
>["event"];

export interface WireSnapshot {
    readonly nodes: readonly WorkflowNode[];
    readonly run: WorkflowRun;
}

const toDate = (value: string | null): Date | null =>
    value === null ? null : new Date(value);

const toRun = (run: StreamSnapshot["run"]): WorkflowRun => ({
    ...run,
    createdAt: new Date(run.createdAt),
    finishedAt: toDate(run.finishedAt),
    startedAt: toDate(run.startedAt),
    updatedAt: new Date(run.updatedAt),
});

const toNode = (node: StreamSnapshot["nodes"][number]): WorkflowNode => ({
    ...node,
    createdAt: new Date(node.createdAt),
    finishedAt: toDate(node.finishedAt),
    routes: [...node.routes],
    startedAt: toDate(node.startedAt),
    updatedAt: new Date(node.updatedAt),
    wakeAt: toDate(node.wakeAt),
});

export const fromWireSnapshot = (snapshot: StreamSnapshot): WireSnapshot => ({
    nodes: snapshot.nodes.map(toNode),
    run: toRun(snapshot.run),
});

export const fromWireEvent = (event: RunStreamEvent): WorkflowEvent => ({
    ...event,
    createdAt: new Date(event.createdAt),
});
