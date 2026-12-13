import type { BuiltDAG } from "@badag/core";
import { check } from "@badag/dialect-airflow";
import type { AirflowDAG } from "@badag/dialect-airflow";

import { backfillOrders } from "./backfill-orders.ts";
import { dailyPricing } from "./daily-pricing.ts";
import { featureRollout } from "./feature-rollout.ts";
import { monthlyBilling } from "./monthly-billing.ts";
import { nightlyReports } from "./nightly-reports.ts";
import { warehouseEtl } from "./warehouse-etl.ts";

interface DagExample {
    readonly dag: AirflowDAG;
    readonly description: string;
}

const EXAMPLES: readonly DagExample[] = [
    {
        dag: dailyPricing,
        description: "Price the daily vendor drop per region.",
    },
    {
        dag: warehouseEtl,
        description: "Normalize and load the landed warehouse export.",
    },
    {
        dag: featureRollout,
        description: "Build a release and ship it behind a short-circuit gate.",
    },
    {
        dag: nightlyReports,
        description: "Render PDF and CSV reports from warehouse metrics.",
    },
    {
        dag: backfillOrders,
        description: "Replay missing order dates and verify the result.",
    },
    {
        dag: monthlyBilling,
        description: "Close the billing period, then trigger the report DAG.",
    },
];

/** One compiled DAG, including the code keyed by node key. */
export interface RegisteredDag {
    readonly key: string;
    readonly description: string;
    readonly built: BuiltDAG;
}

const compiled = EXAMPLES.map(({ dag, description }): RegisteredDag => {
    const built = dag.build();

    return Object.freeze({
        key: dag.key,
        description,
        built,
    });
});

const byKey = new Map(compiled.map((entry) => [entry.key, entry] as const));

/** Every sample DAG, compiled once at module load. */
export const dags = Object.freeze(
    compiled.map(({ key, description, built }) =>
        Object.freeze({
            key,
            description,
            spec: built.spec,
            findings: check(built.spec),
        })
    )
);

/** Resolve one compiled DAG by its declared key. */
export const getDag = (key: string): RegisteredDag | undefined =>
    byKey.get(key);
