import { defineConfig, defineWorker, exports } from "cf/config";

import * as entrypoint from "./src/server" with { type: "cf-worker" };

const WORKER_NAME = "badag-engine";
const DO_NAME = "TaskOrchestrator";

const worker = defineWorker({
    entrypoint,
    name: WORKER_NAME,
    compatibilityDate: "2026-12-01",
    compatibilityFlags: ["nodejs_compat"],
    exports: {
        [DO_NAME]: exports.durableObject({ storage: "sqlite" }),
    },
});

export default defineConfig({ worker });
