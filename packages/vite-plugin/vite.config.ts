import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import url from "node:url";

import { defineConfig } from "vite-plus";

const require = createRequire(import.meta.url);

// tsdown's `tsgo` dts generator only needs a tsc-compatible binary. Use the
// repo's compiler (tsrs) instead of TypeScript 7, which no longer exposes the
// compiler API the default generator needs.
const tsrsDirectory = path.dirname(require.resolve("tsrs/package.json"));
const resolveTsrs = createRequire(require.resolve("tsrs/package.json"));

const { default: getTsrsExePath } = resolveTsrs(
    path.join(tsrsDirectory, "lib", "getExePath.js")
);

const tsrsPath = getTsrsExePath({ fs, module: { createRequire }, path, url });

export default defineConfig({
    pack: {
        entry: { index: "./src/index.ts" },
        deps: { dts: { neverBundle: ["vite"] } },
        dts: {
            generator: "tsgo",
            tsgo: { path: tsrsPath },
        },
        platform: "node",
        // Bundle the dashboard build into this package so the dashboard can
        // stay private while hosts install only `@badag/vite-plugin`.
        copy: ["../dashboard/dist/app"],
    },
});
