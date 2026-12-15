import { branch, dag, sensor, task, TRIGGER_RULE_ENUM } from "@badag/sdk";

const sourceReady = sensor("source-ready", {
    description: "Wait for the vendor price drop.",
    pollIntervalMs: 60_000,
    predicate: () => true,
});

const extract = task("extract", {
    description: "Pull the vendor prices.",
    config: { retries: 2 },
    run: (ctx) => {
        const rows = [
            { region: "us", price: 120 },
            { region: "eu", price: 110 },
        ];

        // Logs land in the run's event stream as `node-log` events.
        ctx.log("pulled vendor prices", { rows: rows.length });

        return rows;
    },
});

const route = branch("route", {
    description: "Pick the regions to price.",
    branches: ["us", "eu"] as const,
    choose: () => "us",
});

const us = task("us", {
    description: "Price the US rows.",
    run: (ctx) => {
        ctx.log("pricing US rows");

        return "priced-us";
    },
});

const eu = task("eu", {
    description: "Price the EU rows.",
    run: () => "priced-eu",
});

const publish = task("publish", {
    description: "Publish after at least one region succeeds.",
    triggerRule: TRIGGER_RULE_ENUM.NoneFailedMinOneSuccess,
    run: () => "published",
});

/** Sensor, task, branch, fan-out/fan-in, and a trigger rule. */
export const dailyPricing = dag("daily-pricing", {
    description: "Price the daily vendor drop per region.",
}).parse`${sourceReady} >> ${extract} >> ${route}`
    .parse`${route} >> ${[us, eu]}`.parse`${[us, eu]} >> ${publish}`;
