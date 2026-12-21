import { describe, expect, it } from "vite-plus/test";

import { badagWorker } from "./config.ts";
import {
    MAIN_DB_BINDING,
    ORCHESTRATOR_EXPORT,
    SCHEDULER_EXPORT,
} from "./constants.ts";

describe(badagWorker, () => {
    it("declares the D1 binding and DO export the runtime reads", () => {
        const config = badagWorker({
            entrypoint: {},
            name: "test-worker",
        });

        expect(config.env?.[MAIN_DB_BINDING]).toMatchObject({ type: "d1" });
        expect(Object.keys(config.env ?? {})).toStrictEqual([MAIN_DB_BINDING]);
        expect(config.exports?.[ORCHESTRATOR_EXPORT]).toMatchObject({
            storage: "sqlite",
            type: "durable-object",
        });
        expect(config.exports?.[SCHEDULER_EXPORT]).toMatchObject({
            storage: "sqlite",
            type: "durable-object",
        });
    });

    it("only adds enable_ctx_exports when the date predates the default", () => {
        const current = badagWorker({
            entrypoint: {},
            name: "test-worker",
        });

        const legacy = badagWorker({
            compatibilityDate: "2025-01-01",
            entrypoint: {},
            name: "test-worker",
        });

        expect(current.compatibilityFlags).not.toContain("enable_ctx_exports");
        expect(legacy.compatibilityFlags).toContain("enable_ctx_exports");
    });
});
