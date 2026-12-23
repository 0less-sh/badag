import { readFileSync } from "node:fs";

import cloudflare from "@cloudflare/oxlint-config/vite-plus";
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
    ...(cloudflare.ignorePatterns ?? []),
];

const sqlTextPlugin = {
    enforce: "pre",
    load: {
        // Only SQL modules need the JavaScript hook; skip the rest in Rust.
        filter: { id: /\.sql$/u },
        handler(id: string) {
            return `export default ${JSON.stringify(readFileSync(id, "utf8"))};`;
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
        env: { ...cloudflare.env, ...core.env },
        extends: [core, vitest, antiSlop, cloudflare],
        // The separate `vp run typecheck` step compiles the workspace; keep
        // type-aware lint rules while avoiding duplicate compiler diagnostics.
        options: { ...cloudflare.options, typeCheck: false },
        rules: {
            "require-await": "off",
            "func-style": "off",
            "anti-slop/no-unsafe-dictionary-type": "off",
            "anti-slop/no-unknown-returns": "off",
            "no-warning-comments": "off",
            "oxc/no-barrel-file": "off",
            "class-methods-use-this": "off",
            "max-classes-per-file": "off",

            // Match the repository's existing array and promise-handler style.
            "typescript/array-type": ["error", { default: "array" }],

            // Cloudflare preset equivalents of existing anti-slop opt-outs.
            "quality/no-unsafe-dictionary-type": "off",
            "quality/no-unknown-returns": "off",

            // Keep these preset rules off where they conflict with existing,
            // deliberate patterns across the codebase; see per-file overrides
            // below for narrower exceptions.
            "import/no-namespace": "off",
            "typescript/consistent-return": "off",
            "typescript/no-base-to-string": "off",
            "typescript/no-confusing-void-expression": "off",
            "typescript/no-unsafe-type-assertion": "off",
            "typescript/promise-function-async": "off",
            "typescript/strict-boolean-expressions": "off",
        },
        overrides: [
            {
                files: ["**/*.{test,spec}.{ts,tsx,mts,cts,js,jsx,mjs,cjs}"],
                rules: {
                    "no-restricted-imports": [
                        "error",
                        {
                            patterns: [
                                {
                                    group: ["vitest", "vitest/*"],
                                    message:
                                        "Import test APIs from vite-plus/test instead of vitest (see AGENTS.md).",
                                },
                            ],
                        },
                    ],
                },
            },
            {
                files: ["**/*.{tsx,jsx}"],
                rules: {
                    "typescript/no-misused-promises": [
                        "error",
                        { checksVoidReturn: { attributes: false } },
                    ],
                    "typescript/strict-void-return": "off",
                },
            },
            {
                // The starter template imports published packages that are not
                // installed in this workspace, so type-aware analysis sees
                // unresolved imports as error types.
                files: ["packages/create-badag/template/**/*.{ts,tsx}"],
                rules: {
                    "typescript/no-unsafe-assignment": "off",
                    "typescript/no-unsafe-call": "off",
                    "typescript/no-unsafe-member-access": "off",
                },
            },
            {
                files: ["**/vite.config.ts"],
                rules: {
                    "typescript/no-unsafe-assignment": "off",
                    "typescript/no-unsafe-call": "off",
                },
            },
            {
                files: ["**/vite/src/migrations.ts"],
                rules: {
                    "typescript/no-unsafe-member-access": "off",
                    "typescript/no-unsafe-return": "off",
                    "typescript/strict-void-return": "off",
                },
            },
            {
                files: ["packages/create-badag/src/cli.ts"],
                rules: {
                    "no-console": "off",
                },
            },
            {
                files: ["packages/dashboard/src/router.tsx"],
                rules: {
                    "typescript/no-deprecated": "off",
                    "typescript/only-throw-error": "off",
                },
            },
            {
                files: ["packages/core/src/graph/graph.ts"],
                rules: {
                    "typescript/no-unsafe-assignment": "off",
                },
            },
            {
                files: ["packages/core/src/graph/revision.ts"],
                rules: {
                    "typescript/no-unsafe-argument": "off",
                },
            },
            {
                files: [
                    "packages/core/src/dag/definition.ts",
                    "packages/runtime/src/runtime/nodes.ts",
                ],
                rules: {
                    "typescript/no-unnecessary-type-arguments": "off",
                },
            },
            {
                files: ["packages/runtime/src/db/main/test-d1.ts"],
                rules: {
                    "quality/no-chained-type-assertions": "off",
                    "typescript/no-unnecessary-type-arguments": "off",
                    "typescript/no-unnecessary-type-assertion": "off",
                    "typescript/no-unnecessary-type-parameters": "off",
                },
            },
            {
                files: [
                    "packages/runtime/src/runtime/catalog.ts",
                    "packages/runtime/src/runtime/runtime.test.ts",
                ],
                rules: {
                    "typescript/no-unnecessary-type-assertion": "off",
                },
            },
            {
                files: [
                    "packages/runtime/src/api/contract.ts",
                    "packages/sdk/src/dialect/presets.ts",
                ],
                rules: {
                    "typescript/no-generated-empty-object-type": "off",
                },
            },
            {
                files: ["apps/docs/components/home-page.tsx"],
                rules: {
                    "typescript/no-misused-spread": "off",
                },
            },
            {
                files: ["packages/runtime/src/auth/http.ts"],
                rules: {
                    "@nkzw/no-instanceof": "off",
                    "typescript/no-misused-spread": "off",
                    "typescript/prefer-nullish-coalescing": "off",
                },
            },
            {
                files: ["packages/sdk/src/dialect/dag.ts"],
                rules: {
                    "typescript/prefer-nullish-coalescing": "off",
                },
            },
            {
                files: [
                    "packages/dashboard/src/components/nodes-table.tsx",
                    "packages/dashboard/src/components/runs-table.tsx",
                ],
                rules: {
                    "react/incompatible-library": "off",
                },
            },
            {
                files: [
                    "packages/dashboard/src/hooks/use-live-run.ts",
                    "packages/dashboard/src/hooks/use-run-stream.ts",
                ],
                rules: {
                    "react/set-state-in-effect": "off",
                },
            },
            {
                files: [
                    "packages/dashboard/src/lib/stream-wire.test.ts",
                    "packages/runtime/src/stream/protocol.test.ts",
                ],
                rules: {
                    "@nkzw/no-instanceof": "off",
                    "typescript/no-unsafe-return": "off",
                },
            },
        ],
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
