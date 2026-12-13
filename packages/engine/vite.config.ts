import { defineConfig } from "vite-plus";

export default defineConfig({
    pack: {
        entry: {
            config: "./src/config.ts",
            "db/main": "./src/db/main/index.ts",
            "db/main/migrations": "./src/db/main/migrations/migrations.ts",
            "db/orchestrator": "./src/db/orchestrator/index.ts",
            "db/orchestrator/migrations":
                "./src/db/orchestrator/migrations/migrations.ts",
            exports: "./src/exports.ts",
            index: "./src/index.ts",
        },
        dts: false,
        exports: false,
        loader: { ".sql": "text" },
        platform: "neutral",
    },
});
