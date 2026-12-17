import { dag, delay, task, TRIGGER_RULE_ENUM } from "@badag/sdk";

const plan = task("plan", {
    description: "Compute the missing order dates.",
    run: () => ["2026-12-01", "2026-12-02"],
});

const backfill = task("backfill", {
    description: "Replay one chunk of orders.",
    config: { retries: 3 },
    run: () => "backfilled",
});

const settle = delay("settle", {
    description: "Wait for indexes to catch up.",
    durationMs: 5000,
});

const verify = task("verify", {
    description: "Compare row counts with the source.",
    run: () => true,
});

const report = task("report", {
    description: "Record the backfill result.",
    run: () => "reported",
});

const cleanup = task("cleanup", {
    description: "Release scratch tables whatever the outcome.",
    triggerRule: TRIGGER_RULE_ENUM.AllDone,
    run: () => "cleaned",
});

/** A linear backfill with a delay and an `all_done` cleanup side branch. */
export const backfillOrders = dag("backfill-orders", {
    description: "Replay missing order dates and verify the result.",
}).parse`${plan} >> ${backfill} >> ${settle} >> ${verify}`
    .parse`${verify} >> ${report}`.parse`${verify} >> ${cleanup}`;
