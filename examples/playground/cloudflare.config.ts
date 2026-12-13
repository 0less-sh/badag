import { bindings, defineConfig, defineWorker, exports } from "cf/config";

import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

const WORKER_NAME = "playground";
const ORCHESTRATOR_CLASSNAME = "WorkflowOrchestrator";

// A fixed local id lets `cf d1 migrations apply --local` target the same
// database `cf dev` binds. Production auto-provisions by name.
const LOCAL_MAIN_DB_ID = "00000000-0000-4000-8000-000000000000";

export default defineConfig(({ mode }) => ({
    worker: defineWorker({
        entrypoint,
        name: WORKER_NAME,
        compatibilityDate: "2026-11-27",
        env: {
            MAIN_DB:
                mode === "production"
                    ? bindings.d1({ name: "playground-main" })
                    : bindings.d1({
                          id: LOCAL_MAIN_DB_ID,
                          name: "playground-main",
                      }),
        },
        exports: {
            [ORCHESTRATOR_CLASSNAME]: exports.durableObject({
                storage: "sqlite",
            }),
        },
    }),
}));
