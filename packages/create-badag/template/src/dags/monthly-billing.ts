import { dag, sensor, task, trigger } from "@badag/sdk";

const billingWindow = sensor("billing-window", {
    description: "Wait for the monthly close window.",
    pollIntervalMs: 3_600_000,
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
export const monthlyBilling = dag("monthly-billing", {
    description: "Close the billing period, then trigger the report DAG.",
}).parse`${billingWindow} >> ${closeBooks} >> ${startReports}`;
