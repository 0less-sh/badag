import ultracite from "ultracite/oxfmt";
import antiSlop from "ultracite/oxlint/anti-slop";
import core from "ultracite/oxlint/core";
import vitest from "ultracite/oxlint/vitest";
import { defineProject } from "vite-plus";

const ignorePatterns = [
    "**/.agents/**",
    "**/.cloudflare/**",
    "**/migrations/**",
    "**/docs/**",
    "**/CHANGELOG.md",
    "**/README.md",
    "AGENTS.md",
    ...(core.ignorePatterns ?? []),
];

export default defineProject({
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
    },
});
