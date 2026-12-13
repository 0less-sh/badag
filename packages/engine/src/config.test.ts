import { describe, expect, it } from "vite-plus/test";

import { badagWorker } from "./config.ts";
import {
    ASSETS_BINDING,
    MAIN_DB_BINDING,
    ORCHESTRATOR_EXPORT,
} from "./constants.ts";

describe(badagWorker, () => {
    it("declares the bindings and DO export the runtime reads", () => {
        const config = badagWorker({
            entrypoint: {},
            name: "test-worker",
        });

        expect(config.env?.[MAIN_DB_BINDING]).toMatchObject({ type: "d1" });
        expect(config.env?.[ASSETS_BINDING]).toMatchObject({ type: "assets" });
        expect(config.exports?.[ORCHESTRATOR_EXPORT]).toMatchObject({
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
