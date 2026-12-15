// oxlint-disable anti-slop/require-safety-comment-for-type-assertion

// Column length limits. SQLite does not enforce these; they document the
// application-level contract and are available for input validation.
export const DAG_KEY_MAX_LENGTH = 100;
export const NODE_KEY_MAX_LENGTH = 100;
export const NODE_TYPE_MAX_LENGTH = 50;
export const REVISION_MAX_LENGTH = 64;

// Lifecycle of one workflow run. The orchestrator database holds one run, so
// this is also the status the main database mirrors for listings.
export const ENUM_RUN_STATUS = {
    /**
     * At least one node has not reached a terminal status.
     */
    Running: "running",

    /**
     * Terminal: every node succeeded or was skipped.
     */
    Succeeded: "succeeded",

    /**
     * Terminal: at least one node failed.
     */
    Failed: "failed",

    /**
     * Terminal: cancelled by a user or by the parent run.
     */
    Cancelled: "cancelled",
} as const;

export type RunStatus = (typeof ENUM_RUN_STATUS)[keyof typeof ENUM_RUN_STATUS];

/** Statuses a run can hold only after it stops running. */
export type TerminalRunStatus = Exclude<
    RunStatus,
    typeof ENUM_RUN_STATUS.Running
>;

export const LIST_RUN_STATUS = [
    ENUM_RUN_STATUS.Running,
    ENUM_RUN_STATUS.Succeeded,
    ENUM_RUN_STATUS.Failed,
    ENUM_RUN_STATUS.Cancelled,
] as const;

// Lifecycle of one node in a run. `queued` and `running` are transient;
// `skipped` and `cancelled` are terminal but not failures.
export const ENUM_NODE_STATUS = {
    /**
     * The row exists, but dependencies, routes, or a wake-up time are unmet.
     */
    Pending: "pending",

    /**
     * Ready to execute and waiting for the orchestrator turn.
     */
    Queued: "queued",

    /**
     * Executing, or suspended on a waiter and carrying `wakeAt`.
     */
    Running: "running",

    /**
     * Terminal: the node produced its value.
     */
    Succeeded: "succeeded",

    /**
     * Terminal: the node errored after its retries were exhausted.
     */
    Failed: "failed",

    /**
     * Terminal: no active route or a trigger rule rejected the node.
     */
    Skipped: "skipped",

    /**
     * Terminal: the run was cancelled.
     */
    Cancelled: "cancelled",
} as const;

export type NodeStatus =
    (typeof ENUM_NODE_STATUS)[keyof typeof ENUM_NODE_STATUS];

export const LIST_NODE_STATUS = [
    ENUM_NODE_STATUS.Pending,
    ENUM_NODE_STATUS.Queued,
    ENUM_NODE_STATUS.Running,
    ENUM_NODE_STATUS.Succeeded,
    ENUM_NODE_STATUS.Failed,
    ENUM_NODE_STATUS.Skipped,
    ENUM_NODE_STATUS.Cancelled,
] as const;

// Node roles from ADR 0013.
export const ENUM_NODE_ROLE = {
    Compute: "compute",
    Router: "router",
    Waiter: "waiter",
} as const;

export type NodeRole = (typeof ENUM_NODE_ROLE)[keyof typeof ENUM_NODE_ROLE];

export const LIST_NODE_ROLE = [
    ENUM_NODE_ROLE.Compute,
    ENUM_NODE_ROLE.Router,
    ENUM_NODE_ROLE.Waiter,
] as const;

// Activation-policy names from ADR 0012 and ADR 0013.
export const ENUM_TRIGGER_RULE = {
    AllSuccess: "all_success",
    AllDone: "all_done",
    OneSuccess: "one_success",
    OneFailed: "one_failed",
    NoneFailed: "none_failed",
    NoneFailedMinOneSuccess: "none_failed_min_one_success",
    AllSkipped: "all_skipped",
} as const;

export type TriggerRule =
    (typeof ENUM_TRIGGER_RULE)[keyof typeof ENUM_TRIGGER_RULE];

export const LIST_TRIGGER_RULE = [
    ENUM_TRIGGER_RULE.AllSuccess,
    ENUM_TRIGGER_RULE.AllDone,
    ENUM_TRIGGER_RULE.OneSuccess,
    ENUM_TRIGGER_RULE.OneFailed,
    ENUM_TRIGGER_RULE.NoneFailed,
    ENUM_TRIGGER_RULE.NoneFailedMinOneSuccess,
    ENUM_TRIGGER_RULE.AllSkipped,
] as const;

// Audit event names persisted for every run.
export const ENUM_EVENT_TYPE = {
    RunStarted: "run-started",
    RunSucceeded: "run-succeeded",
    RunFailed: "run-failed",
    RunCancelled: "run-cancelled",
    NodeStarted: "node-started",
    NodeSucceeded: "node-succeeded",
    NodeFailed: "node-failed",
    NodeSkipped: "node-skipped",
    NodeLog: "node-log",
    NodeWaiting: "node-waiting",
    RouteSelected: "route-selected",
} as const;

export type EventType = (typeof ENUM_EVENT_TYPE)[keyof typeof ENUM_EVENT_TYPE];

export const LIST_EVENT_TYPE = [
    ENUM_EVENT_TYPE.RunStarted,
    ENUM_EVENT_TYPE.RunSucceeded,
    ENUM_EVENT_TYPE.RunFailed,
    ENUM_EVENT_TYPE.RunCancelled,
    ENUM_EVENT_TYPE.NodeStarted,
    ENUM_EVENT_TYPE.NodeSucceeded,
    ENUM_EVENT_TYPE.NodeFailed,
    ENUM_EVENT_TYPE.NodeSkipped,
    ENUM_EVENT_TYPE.NodeWaiting,
    ENUM_EVENT_TYPE.NodeLog,
    ENUM_EVENT_TYPE.RouteSelected,
] as const;

export const DEFAULT = {
    RUN_STATUS: ENUM_RUN_STATUS.Running as RunStatus,
    NODE_STATUS: ENUM_NODE_STATUS.Pending as NodeStatus,
    NODE_ROLE: ENUM_NODE_ROLE.Compute as NodeRole,
    TRIGGER_RULE: ENUM_TRIGGER_RULE.AllSuccess as TriggerRule,
    RETRIES: 0,
} as const;

export const TERMINAL_NODE_STATUS = [
    ENUM_NODE_STATUS.Succeeded,
    ENUM_NODE_STATUS.Failed,
    ENUM_NODE_STATUS.Skipped,
    ENUM_NODE_STATUS.Cancelled,
] as const;

export const TERMINAL_RUN_STATUS = [
    ENUM_RUN_STATUS.Succeeded,
    ENUM_RUN_STATUS.Failed,
    ENUM_RUN_STATUS.Cancelled,
] as const;
