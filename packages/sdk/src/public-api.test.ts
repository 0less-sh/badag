import { describe, expect, it } from "vite-plus/test";

import * as sdk from "./index";

describe("@badag/sdk", () => {
    it("exposes the definition surface and the dialect", () => {
        expect(Object.keys(sdk).toSorted()).toStrictEqual(
            [
                "DAG_KEY_MAX_LENGTH",
                "DAG_KEY_PATTERN",
                "DEFAULT_TRIGGER_RULE",
                "DIALECT_FINDING_CODE",
                "DialectDAG",
                "TRIGGER_RULE_ENUM",
                "assertDagKey",
                "assertRouteLabel",
                "branch",
                "check",
                "checkDialect",
                "compileDags",
                "dag",
                "dagKeyError",
                "delay",
                "getRegistry",
                "installRegistry",
                "isDagKey",
                "parseNotation",
                "sensor",
                "shortCircuit",
                "task",
                "trigger",
            ].toSorted()
        );
    });

    it("declares metadata on the builder itself", () => {
        const extract = sdk.task("extract", { run: () => 42 });
        const load = sdk.task("load", { run: () => "stored" });

        const etl = sdk.dag("etl", {
            description: "Nightly load",
            schedule: { cron: "0 3 * * *" },
        }).parse`${extract} >> ${load}`;

        expect(etl.key).toBe("etl");
        expect(etl.description).toBe("Nightly load");
        expect(etl.schedule).toStrictEqual({ cron: "0 3 * * *" });
        expect(etl.spec().edges).toStrictEqual([
            { from: "extract", to: "load" },
        ]);
    });

    it("omits metadata that was not declared", () => {
        const etl = sdk.dag("etl");

        expect(etl.description).toBeUndefined();
        expect(etl.schedule).toBeUndefined();
        expect(etl.defaultInput).toBeUndefined();
    });

    it("rejects an empty description and a blank cron", () => {
        expect(
            sdk.dag("etl", { description: "  " }).description
        ).toBeUndefined();
        expect(() => sdk.dag("etl", { schedule: { cron: " " } })).toThrow(
            /non-empty cron/u
        );
    });

    it("rejects an id outside the key convention", () => {
        expect(() => sdk.dag("bad id")).toThrow(/DAG id/u);
    });
});
