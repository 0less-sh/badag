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

const sqlTextPlugin = {
    name: "badag-sql-text",
    enforce: "pre",
    load: {
        // Only SQL modules need the JavaScript hook; skip the rest in Rust.
        filter: { id: /\.sql$/u },
        handler(id: string) {
            return `export default ${JSON.stringify(fs.readFileSync(id, "utf-8"))};`;
        },
    },
} as const;

export default defineConfig({
    plugins: [sqlTextPlugin],
    pack: {
        entry: {
            contract: "./src/api/contract.ts",
            config: "./src/config.ts",
            cron: "./src/runtime/cron.ts",
            "db/main/index": "./src/db/main/index.ts",
            "db/main/migrations/migrations":
                "./src/db/main/migrations/migrations.ts",
            "db/orchestrator/index": "./src/db/orchestrator/index.ts",
            "db/orchestrator/migrations/migrations":
                "./src/db/orchestrator/migrations/migrations.ts",
            exports: "./src/exports.ts",
            index: "./src/index.ts",
            "stream/protocol": "./src/stream/protocol.ts",
        },
        // `@badag/sdk` is the published definition API and a runtime

        // dependency. `@badag/core` is private, so it is bundled for runtime
        // and kept external only in the declaration graph (runtime's public
        // types reference the SDK, never core).
        deps: {
            alwaysBundle: ["@badag/core"],
            dts: { neverBundle: ["@badag/core", "@badag/sdk"] },
            onlyBundle: ["@standard-schema/spec"],
        },
        dts: {
            generator: "tsgo",
            tsconfig: "./tsconfig.pack.json",
            tsgo: {
                path: tsrsPath,
            },
        },
        exports: true,
        loader: { ".sql": "text" },
        platform: "neutral",
    },
});
