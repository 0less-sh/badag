import {
    branch,
    dag,
    delay,
    sensor,
    shortCircuit,
    TRIGGER_RULE_ENUM,
    task,
    trigger,
} from "@badag/sdk";
import type { StandardSchemaV1 } from "@standard-schema/spec";

// The schema declares the produced value's type; the SDK type-checks the task's
// return against it. The runtime stores the produced value as declared (ADR 0004).
// oxlint-disable anti-slop/no-unknown-parameters, anti-slop/no-runtime-typeof -- the Standard Schema validator validates an unknown boundary value.
const positiveAmountSchema: StandardSchemaV1<number, number> = {
    "~standard": {
        validate: (value) => {
            if (
                typeof value === "number" &&
                Number.isFinite(value) &&
                value > 0
            ) {
                return { value };
            }

            return {
                issues: [{ message: "Expected a positive amount" }],
            };
        },
        vendor: "badag-playground",
        version: 1,
    },
};
// oxlint-enable anti-slop/no-unknown-parameters, anti-slop/no-runtime-typeof

const ledgerReady = sensor("ledger-ready", {
    description: "Wait until the ledger feed reports ready.",
    pollIntervalMs: 250,
    predicate: async (ctx) => {
        ctx.log("checking ledger readiness");

        return true;
    },
});

const settlementWindow = delay("settlement-window", {
    description: "Give the upstream ledger a short settlement window.",
    durationMs: 1500,
    triggerRule: TRIGGER_RULE_ENUM.AllSuccess,
});

const fetchInvoices = task("fetch-invoices", {
    description: "Pull the invoice batch for the settlement run.",
    config: {
        batchSize: 250,
        owner: "billing",
        retries: 2,
    },
    run: async (ctx) => {
        const invoices = [
            { amount: 120, id: "INV-1001" },
            { amount: 185.5, id: "INV-1002" },
            { amount: 123, id: "INV-1003" },
        ];

        ctx.log("pulled invoice batch", { count: invoices.length });

        return invoices;
    },
});

const routeRegion = branch("route-region", {
    branches: ["us-ledger", "eu-ledger", "apac-ledger"] as const,
    choose: async (ctx) => {
        ctx.log("selecting regional ledgers", { regions: ["us", "eu"] });

        return ["us-ledger", "eu-ledger"];
    },
    description: "Activate the US and EU ledgers; leave APAC inactive.",
});

const usLedger = task("us-ledger", {
    config: { currency: "USD", retries: 1 },
    description: "Post the US ledger batch.",
    run: (ctx) => {
        ctx.log("posted US ledger", { currency: "USD" });

        return { currency: "USD", lines: 2 };
    },
});

const euLedger = task("eu-ledger", {
    config: { currency: "EUR", retries: 1 },
    description: "Post the EU ledger batch.",
    run: (ctx) => {
        ctx.log("posted EU ledger", { currency: "EUR" });

        return { currency: "EUR", lines: 1 };
    },
});

const apacLedger = task("apac-ledger", {
    config: { currency: "JPY", retries: 1 },
    description: "Post the APAC ledger batch when that route is active.",
    run: () => ({ currency: "JPY", lines: 0 }),
});

const reconcileLedger = task("reconcile-ledger", {
    config: { priority: "high", retries: 3 },
    description: "Reconcile whichever regional ledger routes succeeded.",
    output: positiveAmountSchema,
    run: (ctx) => {
        ctx.log("reconciled regional ledgers");

        return 428.5;
    },
    triggerRule: TRIGGER_RULE_ENUM.OneSuccess,
});

const failureAlert = task("failure-alert", {
    description: "Page the on-call rotation only if a ledger failed.",
    run: (ctx) => {
        ctx.log("sending failure alert");

        return "alerted";
    },
    triggerRule: TRIGGER_RULE_ENUM.OneFailed,
});

const archiveGate = branch("archive-gate", {
    branches: ["archive-hot", "archive-cold"] as const,
    choose: (ctx) => {
        ctx.log("archive tier not requested");

        return [];
    },
    description: "Optional archive tier; this run deliberately selects none.",
});

const archiveHot = task("archive-hot", {
    description: "Move settled invoices to hot archive storage.",
    run: () => "hot-archived",
});

const archiveCold = task("archive-cold", {
    description: "Move settled invoices to cold archive storage.",
    run: () => "cold-archived",
});

const archiveSummary = task("archive-summary", {
    description: "Record that every archive route was skipped.",
    run: (ctx) => {
        ctx.log("no archive tier selected");

        return { archived: 0 };
    },
    triggerRule: TRIGGER_RULE_ENUM.AllSkipped,
});

const publishGate = shortCircuit("publish-gate", {
    condition: async (ctx) => {
        ctx.log("evaluating publish gate");

        return true;
    },
    description: "Publish the settlement batch when the gate passes.",
});

const run = task("run", {
    description: "Publish the settled ledger batch.",
    run: (ctx) => {
        ctx.log("published settlement batch");

        return "published";
    },
});

const skip = task("skip", {
    description: "Keep the settlement batch unpublished.",
    run: () => "unpublished",
});

const publishSummary = task("publish-summary", {
    description: "Summarize the publish outcome after either gate branch.",
    run: (ctx) => {
        ctx.log("publish summary ready");

        return "published-summary";
    },
    triggerRule: TRIGGER_RULE_ENUM.NoneFailedMinOneSuccess,
});

const reconciliationReport = task("reconciliation-report", {
    description:
        "Assemble the settlement report from reconciliation and archive state.",
    run: (ctx) => {
        ctx.log("assembled reconciliation report");

        return { archived: 0, total: 428.5 };
    },
    triggerRule: TRIGGER_RULE_ENUM.NoneFailed,
});

const startAudit = trigger("start-audit", {
    dagId: "feature-rollout",
    description: "Fire the feature-rollout DAG without waiting for it.",
    waitForCompletion: false,
});

const awaitReports = trigger("await-reports", {
    dagId: "nightly-reports",
    description: "Run nightly-reports and wait for the child run to finish.",
    waitForCompletion: true,
});

const finalizeSettlement = task("finalize-settlement", {
    description:
        "Finalize once publishes, reports, and the awaited child finish.",
    run: (ctx) => {
        ctx.log("settlement finalized");

        return "settled";
    },
    triggerRule: TRIGGER_RULE_ENUM.AllDone,
});

/**
 * End-to-end settlement showcase covering every preset and option surface.
 *
 * - metadata: description, default input, and two schedules (timezone, catchUp, input)
 * - presets: task, branch, sensor, delay, shortCircuit, trigger
 * - routing: multi-select branch, deliberately empty branch, short-circuit run/skip
 * - activation: all_success, one_success, one_failed, all_skipped, none_failed,
 *   none_failed_min_one_success, and all_done
 * - execution: async implementations, ctx.log events, retries, custom config,
 *   an output schema, and fire-and-forget plus wait-for-completion child triggers
 * - wiring: `>>`, `<<`, groups, and multiple parse calls
 */
export const ledgerSettlement = dag("ledger-settlement", {
    defaultInput: {
        currency: "USD",
        dryRun: false,
        region: "us",
    },
    description:
        "Settle regional ledgers end to end: wait, route, reconcile, publish, trigger children, and finalize.",
    schedule: [
        {
            catchUp: "latest",
            cron: "0 2 * * *",
            input: { mode: "nightly" },
            timezone: "UTC",
        },
        {
            catchUp: "skip",
            cron: "0 14 * * 1-5",
            input: { mode: "intraday" },
            timezone: "Asia/Jakarta",
        },
    ],
}).parse`${ledgerReady} >> ${settlementWindow}`
    .parse`${settlementWindow} >> ${[fetchInvoices, archiveGate]}`
    .parse`${fetchInvoices} >> ${routeRegion}`
    .parse`${routeRegion} >> ${[usLedger, euLedger, apacLedger]}`
    .parse`${[usLedger, euLedger, apacLedger]} >> ${[reconcileLedger, failureAlert]}`
    .parse`${archiveGate} >> ${[archiveHot, archiveCold]}`
    .parse`${archiveSummary} << ${[archiveHot, archiveCold]}`
    .parse`${reconcileLedger} >> ${publishGate}`
    .parse`${publishGate} >> ${[run, skip]}`
    .parse`${[run, skip]} >> ${publishSummary}`
    .parse`${[reconcileLedger, archiveSummary]} >> ${reconciliationReport}`
    .parse`${publishSummary} >> ${[startAudit, awaitReports]}`
    .parse`${[startAudit, awaitReports, reconciliationReport, failureAlert]} >> ${finalizeSettlement}`;
