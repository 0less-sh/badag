import type {
    WorkflowEvent,
    WorkflowNode,
    WorkflowRun,
    WorkflowSnapshot,
} from "@badag/runtime/contract";

import {
    RUN_STATUS_FAILED,
    RUN_STATUS_RUNNING,
    RUN_STATUS_SUCCEEDED,
} from "./constants.ts";

type NodeStatus = WorkflowSnapshot["nodes"][number]["status"];

type RunStatus = WorkflowSnapshot["run"]["status"];

export interface RunState {
    readonly nodes: readonly WorkflowNode[];
    readonly run: WorkflowRun;
}

export interface LiveRun extends RunState {
    readonly events: readonly WorkflowEvent[];
}

const nodeStatusForEvent = (
    type: WorkflowEvent["type"]
): NodeStatus | undefined => {
    switch (type) {
        case "node-failed": {
            return RUN_STATUS_FAILED;
        }

        case "node-skipped": {
            return "skipped";
        }

        case "node-started": {
            return RUN_STATUS_RUNNING;
        }

        case "node-succeeded": {
            return RUN_STATUS_SUCCEEDED;
        }

        case "node-waiting": {
            return RUN_STATUS_RUNNING;
        }

        default: {
            return undefined;
        }
    }
};

const runStatusForEvent = (
    type: WorkflowEvent["type"]
): RunStatus | undefined => {
    switch (type) {
        case "run-cancelled": {
            return "cancelled";
        }

        case "run-failed": {
            return RUN_STATUS_FAILED;
        }

        case "run-started": {
            return RUN_STATUS_RUNNING;
        }

        case "run-succeeded": {
            return RUN_STATUS_SUCCEEDED;
        }

        default: {
            return undefined;
        }
    }
};

const stringField = (
    data: Record<string, unknown> | null,
    key: string
): string | null => {
    if (data === null) {
        return null;
    }

    const value = data[key];

    // oxlint-disable-next-line anti-slop/no-runtime-typeof -- event data is open JSON; read one optional string field here.
    return typeof value === "string" ? value : null;
};

/**
 * Fold one stream event into the current node/run snapshot.
 *
 * Events carry transitions, not full rows: terminal node outputs and finished
 * timestamps arrive when the detail view reconciles through `runs.get`.
 */
export const applyEventToState = (
    state: RunState,
    event: WorkflowEvent
): RunState => {
    const nextRunStatus = runStatusForEvent(event.type);
    const nextNodeStatus = nodeStatusForEvent(event.type);

    if (
        nextRunStatus === undefined &&
        (nextNodeStatus === undefined || event.nodeKey === null)
    ) {
        return state;
    }

    const run =
        nextRunStatus === undefined
            ? state.run
            : {
                  ...state.run,
                  status: nextRunStatus,
                  updatedAt: event.createdAt,
              };

    const nodes =
        nextNodeStatus === undefined || event.nodeKey === null
            ? state.nodes
            : state.nodes.map((node) => {
                  if (node.key !== event.nodeKey) {
                      return node;
                  }

                  const updates: Partial<WorkflowNode> = {
                      status: nextNodeStatus,
                      updatedAt: event.createdAt,
                  };

                  const error = stringField(event.data, "error");
                  const reason = stringField(event.data, "reason");

                  if (error !== null) {
                      updates.error = error;
                  }

                  if (reason !== null) {
                      updates.reason = reason;
                  }

                  return { ...node, ...updates };
              });

    return { ...state, nodes, run };
};

export const mergeStreamEvent = (
    current: LiveRun,
    event: WorkflowEvent
): LiveRun => {
    if (current.events.some((item) => item.id === event.id)) {
        return current;
    }

    const state = applyEventToState(
        { nodes: current.nodes, run: current.run },
        event
    );

    return {
        events: [...current.events, event],
        nodes: state.nodes,
        run: state.run,
    };
};
