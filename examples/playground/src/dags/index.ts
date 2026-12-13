import { defineDag } from "@badag/engine";

import { backfillOrders as backfillOrdersDag } from "./backfill-orders.ts";
import { dailyPricing as dailyPricingDag } from "./daily-pricing.ts";
import { featureRollout as featureRolloutDag } from "./feature-rollout.ts";
import { monthlyBilling as monthlyBillingDag } from "./monthly-billing.ts";
import { nightlyReports as nightlyReportsDag } from "./nightly-reports.ts";
import { warehouseEtl as warehouseEtlDag } from "./warehouse-etl.ts";

export const dailyPricing = defineDag(dailyPricingDag, {
    description: "Price the daily vendor drop per region.",
});

export const warehouseEtl = defineDag(warehouseEtlDag, {
    description: "Normalize and load the landed warehouse export.",
});

export const featureRollout = defineDag(featureRolloutDag, {
    description: "Build a release and ship it behind a short-circuit gate.",
});

export const nightlyReports = defineDag(nightlyReportsDag, {
    description: "Render PDF and CSV reports from warehouse metrics.",
});

export const backfillOrders = defineDag(backfillOrdersDag, {
    description: "Replay missing order dates and verify the result.",
});

export const monthlyBilling = defineDag(monthlyBillingDag, {
    description: "Close the billing period, then trigger the report DAG.",
});
