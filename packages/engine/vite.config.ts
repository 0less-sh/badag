import { readFileSync } from "node:fs";
import path from "node:path";

import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { devtools } from "@tanstack/devtools-vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import { redact as viteRedact } from "@tanstack/redact/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig, lazyPlugins } from "vite-plus";

// Drizzle emits migrations as `import sql from "./0000_x.sql"`. Vite treats
// unknown extensions as asset URLs, so resolve them to a virtual module that
// exports the SQL text for the Durable Object.
const SQL_VIRTUAL_PREFIX = "\0sql:";

const sqlAsText = {
    name: "sql-as-text",
    enforce: "pre" as const,
    resolveId(source: string, importer?: string) {
        if (!(source.endsWith(".sql") && importer)) {
            return;
        }

        return `${SQL_VIRTUAL_PREFIX}${path.resolve(path.dirname(importer), source)}`;
    },
    load(id: string) {
        if (!id.startsWith(SQL_VIRTUAL_PREFIX)) {
            return;
        }

        const file = id.slice(SQL_VIRTUAL_PREFIX.length);

        return `export default ${JSON.stringify(readFileSync(file, "utf-8"))};`;
    },
};

export default defineConfig(async () => ({
    resolve: { tsconfigPaths: true },

    plugins: lazyPlugins(() => [
        sqlAsText,
        devtools(),
        cloudflare({ viteEnvironment: { name: "ssr" } }),
        tailwindcss(),
        tanstackStart(),
        viteReact(),
        viteRedact(),
    ]),

    pack: {
        entry: ["./src/index.ts"],
        generator: "tsgo",
        tsgo: { path: "./node_modules/tsrs/bin/tsrs" },
        // DB subpaths point at source so workspace consumers import the schema
        // without a prior pack; keep the hand-maintained exports map.
        exports: false,
    },
}));
