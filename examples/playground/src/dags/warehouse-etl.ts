import { dag, delay, task, TRIGGER_RULE_ENUM } from "@badag/sdk";

const cooldown = delay("cooldown", {
    description: "Let the upstream export settle.",
    durationMs: 30_000,
});

const extract = task("extract", {
    description: "Read the landed export.",
    config: { retries: 1 },
    run: () => ["orders"],
});

const orders = task("orders", {
    description: "Normalize order rows.",
    run: () => "orders",
});

const customers = task("customers", {
    description: "Normalize customer rows.",
    run: () => "customers",
});

const reconcile = task("reconcile", {
    description: "Reconcile both tables once they finish.",
    triggerRule: TRIGGER_RULE_ENUM.AllDone,
    run: () => "reconciled",
});

const load = task("load", {
    description: "Write the warehouse tables.",
    run: () => "loaded",
});

/** Delay, fan-out, fan-in, retries, and an `all_done` join. */
export const warehouseEtl = dag("warehouse-etl", {
    description: "Normalize and load the landed warehouse export.",
}).parse`${cooldown} >> ${extract}`.parse`${extract} >> ${[orders, customers]}`
    .parse`${[orders, customers]} >> ${reconcile}`
    .parse`${reconcile} >> ${load}`;
