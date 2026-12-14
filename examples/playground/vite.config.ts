import { readFileSync } from "node:fs";
import path from "node:path";

import { cloudflare } from "@cloudflare/vite-plugin";
import type { Plugin } from "vite-plus";
import { defineConfig } from "vite-plus";

// Drizzle emits migrations as `import sql from "./0000_x.sql"`. Vite treats
// unknown extensions as asset URLs, so resolve them to a virtual module that
// exports the SQL text for the actor.
const SQL_VIRTUAL_PREFIX = "\0sql:";

const sqlAsText: Plugin = {
    name: "sql-as-text",
    enforce: "pre",
    resolveId(source, importer) {
        if (!(source.endsWith(".sql") && importer)) {
            return;
        }

        return `${SQL_VIRTUAL_PREFIX}${path.resolve(path.dirname(importer), source)}`;
    },
    load(id) {
        if (!id.startsWith(SQL_VIRTUAL_PREFIX)) {
            return;
        }

        const file = id.slice(SQL_VIRTUAL_PREFIX.length);

        return `export default ${JSON.stringify(readFileSync(file, "utf-8"))};`;
    },
};

export default defineConfig({
    plugins: [sqlAsText, cloudflare()],
});
