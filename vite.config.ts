import { readFileSync } from "node:fs";

import ultracite from "ultracite/oxfmt";
import antiSlop from "ultracite/oxlint/anti-slop";
import core from "ultracite/oxlint/core";
import vitest from "ultracite/oxlint/vitest";
import { defineProject } from "vite-plus";

const ignorePatterns = [
    "**/.agents/**",
    "**/.cloudflare/**",
    "**/migrations/**",
    "**/AGENTS.md",
    "**/CHANGELOG.md",
    "**/README.md",
    "docs/**",
    "apps/docs/.cache/**",
    "apps/docs/.next/**",
    "apps/docs/.source/**",
    "apps/docs/content/**",
    "apps/docs/next-env.d.ts",
    "apps/docs/out/**",
    ...(core.ignorePatterns ?? []),
];

const sqlTextPlugin = {
    enforce: "pre",
    load: {
        // Only SQL modules need the JavaScript hook; skip the rest in Rust.
        filter: { id: /\.sql$/u },
        handler(id: string) {
            return `export default ${JSON.stringify(readFileSync(id, "utf-8"))};`;
        },
    },
    name: "badag-sql-text",
} as const;

export default defineProject({
    plugins: [sqlTextPlugin],

    fmt: {
        ...ultracite,
        ignorePatterns,
        tabWidth: 4,
    },

    lint: {
        ignorePatterns,
        env: core.env,
        extends: [core, vitest, antiSlop],
        rules: {
            "require-await": "off",
            "func-style": "off",
            "anti-slop/no-unsafe-dictionary-type": "off",
            "anti-slop/no-unknown-returns": "off",
            "no-warning-comments": "off",
            "oxc/no-barrel-file": "off",
            "class-methods-use-this": "off",
            "max-classes-per-file": "off",
        },
    },

    staged: {
        "*": "vp check --fix",
    },

    test: {
        include: ["**/*.test.ts"],
        isolate: false,
        maxWorkers: 3,
    },
});
