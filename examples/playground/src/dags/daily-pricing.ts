import {
    branch,
    createDAG,
    sensor,
    task,
    TRIGGER_RULE_ENUM,
} from "@badag/dialect-airflow";

const sourceReady = sensor("source-ready", {
    description: "Wait for the vendor price drop.",
    pokeIntervalMs: 60_000,
    predicate: () => true,
});

const extract = task("extract", {
    description: "Pull the vendor prices.",
    config: { retries: 2 },
    run: () => [
        { region: "us", price: 120 },
        { region: "eu", price: 110 },
    ],
});

const route = branch("route", {
    description: "Pick the regions to price.",
    branches: ["us", "eu"] as const,
    choose: () => "us",
});

const us = task("us", {
    description: "Price the US rows.",
    run: () => "priced-us",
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
export const dailyPricing = createDAG("daily-pricing")
    .parse`${sourceReady} >> ${extract} >> ${route}`
    .parse`${route} >> ${[us, eu]}`.parse`${[us, eu]} >> ${publish}`;
