import { badagWorker } from "@badag/runtime/config";
import { defineConfig } from "cf/config";

import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

const WORKER_NAME = "__WORKER_NAME__";

export default defineConfig(({ mode }) => ({
    worker: {
        ...badagWorker({
            entrypoint,
            mode,
            name: WORKER_NAME,
        }),
        assets: {
            notFoundHandling: "single-page-application",
            runWorkerFirst: ["/api/*"],
        },
    },
}));
