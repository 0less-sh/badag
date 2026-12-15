/** Route activation and trigger-rule policy. */
import { constants as workflowConstants } from "../db/orchestrator/index.ts";
import type {
    Decision,
    RunState,
    WorkflowNodeRow,
    WorkflowNodeStatus,
} from "./types.ts";
import { show } from "./values.ts";

const TERMINAL_NODE_STATUS: ReadonlySet<string> = new Set(
    workflowConstants.TERMINAL_NODE_STATUS
);

const TERMINAL_RUN_STATUS: ReadonlySet<string> = new Set(
    workflowConstants.TERMINAL_RUN_STATUS
);

export const TRIGGER_RULES: ReadonlySet<string> = new Set(
    workflowConstants.LIST_TRIGGER_RULE
);

export const NODE_ROLES: ReadonlySet<string> = new Set(
    workflowConstants.LIST_NODE_ROLE
);

export const isTerminalNode = (status: string): boolean =>
    TERMINAL_NODE_STATUS.has(status);

export const isTerminalRun = (status: string): boolean =>
    TERMINAL_RUN_STATUS.has(status);

// Values cross the implementation boundary untyped; these helpers establish
// the domain value before it is stored or compared.
// oxlint-disable anti-slop/no-runtime-typeof

function activates(
    policy: string,
    outcomes: readonly WorkflowNodeStatus[]
): boolean {
    switch (policy) {
        case workflowConstants.ENUM_TRIGGER_RULE.AllSuccess: {
            return outcomes.every(
                (outcome) =>
                    outcome === workflowConstants.ENUM_NODE_STATUS.Succeeded
            );
        }

        case workflowConstants.ENUM_TRIGGER_RULE.AllDone: {
            return true;
        }

        case workflowConstants.ENUM_TRIGGER_RULE.OneSuccess: {
            return outcomes.some(
                (outcome) =>
                    outcome === workflowConstants.ENUM_NODE_STATUS.Succeeded
            );
        }

        case workflowConstants.ENUM_TRIGGER_RULE.OneFailed: {
            return outcomes.some(
                (outcome) =>
                    outcome === workflowConstants.ENUM_NODE_STATUS.Failed
            );
        }

        case workflowConstants.ENUM_TRIGGER_RULE.NoneFailed: {
            return outcomes.every(
                (outcome) =>
                    outcome !== workflowConstants.ENUM_NODE_STATUS.Failed &&
                    outcome !== workflowConstants.ENUM_NODE_STATUS.Cancelled
            );
        }

        case workflowConstants.ENUM_TRIGGER_RULE.NoneFailedMinOneSuccess: {
            return (
                outcomes.every(
                    (outcome) =>
                        outcome !== workflowConstants.ENUM_NODE_STATUS.Failed &&
                        outcome !== workflowConstants.ENUM_NODE_STATUS.Cancelled
                ) &&
                outcomes.some(
                    (outcome) =>
                        outcome === workflowConstants.ENUM_NODE_STATUS.Succeeded
                )
            );
        }

        case workflowConstants.ENUM_TRIGGER_RULE.AllSkipped: {
            return (
                outcomes.length > 0 &&
                outcomes.every(
                    (outcome) =>
                        outcome === workflowConstants.ENUM_NODE_STATUS.Skipped
                )
            );
        }

        default: {
            return false;
        }
    }
}

export const decide = (
    state: RunState,
    node: WorkflowNodeRow,
    now: number
): Decision => {
    if (isTerminalNode(node.status)) {
        return { type: "pending" };
    }

    if (node.status === workflowConstants.ENUM_NODE_STATUS.Running) {
        if (node.wakeAt === null) {
            return {
                type: "fail",
                error: "Node execution was interrupted before it completed",
            };
        }

        if (node.wakeAt.getTime() > now) {
            return { type: "pending" };
        }

        return { type: "resume" };
    }

    const edges = state.prepared.incoming.get(node.key) ?? [];

    const enabled = node.targeted
        ? edges
        : edges.filter(
              (edge) => edge.label === "" || state.activeLabels.has(edge.label)
          );

    // An upstream router may still select a label that activates one of these
    // edges, so wait until every predecessor settles before treating the
    // currently inactive edge set as final.
    for (const edge of edges) {
        const upstream = state.nodes.get(edge.from);

        if (upstream === undefined || !isTerminalNode(upstream.status)) {
            return { type: "pending" };
        }
    }

    if (edges.length > 0 && enabled.length === 0) {
        return { type: "skip", reason: "no active route" };
    }

    if (enabled.length > 0) {
        if (!TRIGGER_RULES.has(node.triggerRule)) {
            return {
                type: "fail",
                error: `Unknown trigger rule ${show(node.triggerRule)}`,
            };
        }

        const outcomes = enabled.map((edge) => {
            const upstream = state.nodes.get(edge.from);

            return (
                upstream?.status ?? workflowConstants.ENUM_NODE_STATUS.Failed
            );
        });

        if (!activates(node.triggerRule, outcomes)) {
            return {
                type: "skip",
                reason: `activation policy ${node.triggerRule}`,
            };
        }
    }

    return { type: "run" };
};
