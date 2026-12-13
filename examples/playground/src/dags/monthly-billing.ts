import { createDAG, sensor, task, trigger } from "@badag/dialect-airflow";

const billingWindow = sensor("billing-window", {
    description: "Wait for the monthly close window.",
    pokeIntervalMs: 3_600_000,
    predicate: () => true,
});

const closeBooks = task("close-books", {
    description: "Close the billing period.",
    config: { retries: 2 },
    run: () => "closed",
});

const startReports = trigger("start-reports", {
    description: "Start the shared report pipeline and wait for it.",
    dagId: "nightly-reports",
    waitForCompletion: true,
});

/** A cross-DAG trigger into `nightly-reports`. */
export const monthlyBilling = createDAG("monthly-billing")
    .parse`${billingWindow} >> ${closeBooks} >> ${startReports}`;
