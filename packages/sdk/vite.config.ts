import { defineConfig } from "vite-plus";

export default defineConfig({
    pack: {
        // Core is source-only, so the SDK inlines it into the published bundle
        // instead of publishing it as a runtime dependency.
        deps: {
            alwaysBundle: ["@badag/core"],
            onlyBundle: ["@standard-schema/spec"],
        },
        dts: { generator: "oxc" },
        exports: true,
    },

    test: {
        include: ["**/*.test.ts"],
        reporters: ["default", "junit"],
        outputFile: {
            junit: "reports/vitest-junit.xml",
        },
        typecheck: {
            enabled: true,
            checker: "tsrs",
            include: ["**/*.test.ts"],
        },
    },
});
