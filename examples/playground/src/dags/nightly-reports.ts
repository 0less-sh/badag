import { dag, sensor, task, TRIGGER_RULE_ENUM } from "@badag/sdk";

const warehouseReady = sensor("warehouse-ready", {
    description: "Wait until the warehouse has finished loading.",
    pollIntervalMs: 15_000,
    predicate: () => true,
});

const collect = task("collect-metrics", {
    description: "Collect the report inputs.",
    run: () => "metrics",
});

const pdf = task("render-pdf", {
    description: "Render the PDF report.",
    config: { retries: 2 },
    run: () => "pdf",
});

const csv = task("render-csv", {
    description: "Render the CSV export.",
    run: () => "csv",
});

const email = task("email", {
    description: "Send the reports once both renders finish.",
    triggerRule: TRIGGER_RULE_ENUM.NoneFailedMinOneSuccess,
    run: () => "sent",
});

/** A sensor feeding a fan-out/fan-in report render. */
export const nightlyReports = dag("nightly-reports", {
    description: "Render PDF and CSV reports from warehouse metrics.",
}).parse`${warehouseReady} >> ${collect}`.parse`${collect} >> ${[pdf, csv]}`
    .parse`${[pdf, csv]} >> ${email}`;
