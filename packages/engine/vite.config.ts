import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import url from "node:url";

import { defineConfig } from "vite-plus";

const require = createRequire(import.meta.url);

// tsdown's `tsgo` dts generator only needs a tsc-compatible binary. Use the
// repo's compiler (tsrs) instead of TypeScript 7, which no longer exposes the
// compiler API the default generator needs. Resolve the native binary through
// tsrs's own launcher so the platform package lookup stays in one place.
const tsrsDirectory = path.dirname(require.resolve("tsrs/package.json"));

const resolveTsrs = createRequire(require.resolve("tsrs/package.json"));

const { default: getTsrsExePath } = resolveTsrs(
    path.join(tsrsDirectory, "lib", "getExePath.js")
);

const tsrsPath = getTsrsExePath({ fs, module: { createRequire }, path, url });

export default defineConfig({
    pack: {
        entry: {
            config: "./src/config.ts",
            "db/main/index": "./src/db/main/index.ts",
            "db/main/migrations/migrations":
                "./src/db/main/migrations/migrations.ts",
            "db/orchestrator/index": "./src/db/orchestrator/index.ts",
            "db/orchestrator/migrations/migrations":
                "./src/db/orchestrator/migrations/migrations.ts",
            exports: "./src/exports.ts",
            index: "./src/index.ts",
        },
        // The workspace packages are bundled into this one. The engine only
        // consumes the dialect's `check()`; hosts author DAGs with
        // `@badag/sdk` separately.
        deps: {
            alwaysBundle: ["@badag/core", "@badag/sdk"],
            onlyBundle: ["@standard-schema/spec"],
        },
        dts: {
            generator: "tsgo",
            // The workspace sources are bundled into this package, so the
            // declaration build has to include them.
            tsconfig: "../tsconfig.engine-pack.json",
            tsgo: {
                path: tsrsPath,
            },
        },
        exports: false,
        loader: { ".sql": "text" },
        platform: "neutral",
    },
});
