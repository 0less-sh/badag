import { readFileSync } from "node:fs";
import path from "node:path";

import { badag } from "@badag/vite";
import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite-plus";

// Drizzle emits migrations as `import sql from "./0000_x.sql"`. Vite treats
// unknown extensions as asset URLs, so resolve them to a virtual module that
// exports the SQL text for the actor.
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

export default defineConfig({
    plugins: [badag(), sqlAsText, cloudflare()],
});
