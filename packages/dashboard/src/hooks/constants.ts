/** Hook-level constants shared by live run and stream subscriptions. */

export const TERMINAL_NODE_EVENTS = new Set([
    "node-failed",
    "node-skipped",
    "node-succeeded",
]);

export const TERMINAL_RUN_EVENTS = new Set([
    "run-cancelled",
    "run-failed",
    "run-succeeded",
]);
