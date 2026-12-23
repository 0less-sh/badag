import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite-plus";

const hostOrigin = process.env.BADAG_API_ORIGIN ?? "http://localhost:5173";

// Stateless files that can share worker environments. The UI files with
// leaked async timers stay in the default isolated project.
const sharedTestFiles = [
    "src/components/cancel-run-dialog.test.tsx",
    "src/components/nodes-table.test.tsx",
    "src/components/run-events-panel.test.tsx",
    "src/components/run-header.test.tsx",
    "src/components/run-nodes-panel.test.tsx",
    "src/components/runs-table.test.tsx",
    "src/components/split-run-button.test.tsx",
    "src/components/status-badge.test.tsx",
    "src/components/theme-toggle.test.tsx",
    "src/components/ui.test.tsx",
    "src/hooks/use-live-run.test.tsx",
    "src/hooks/use-run-stream.test.tsx",
    "src/hooks/use-theme.test.tsx",
    "src/lib/auth.test.ts",
    "src/lib/format.test.ts",
    "src/lib/query-client.test.ts",
    "src/lib/run-state.test.ts",
    "src/lib/stream-wire.test.ts",
    "src/lib/theme.test.tsx",
];

export default defineConfig({
    plugins: [react(), tailwindcss()],

    build: {
        emptyOutDir: true,
        outDir: "dist/app",
        rolldownOptions: {
            output: {
                // Keep the React runtime in a stable chunk so app edits do not
                // re-download it on repeat visits.
                codeSplitting: {
                    groups: [
                        {
                            name: "react",
                            priority: 20,
                            test: /node_modules[\\/](?<packages>react|react-dom|scheduler)[\\/]/u,
                        },
                    ],
                },
            },
        },
        target: "esnext",
    },

    server: {
        port: 5174,
        proxy: {
            "/api": {
                target: hostOrigin,
                ws: true,
            },
        },
    },

    test: {
        css: false,
        environment: "jsdom",
        maxWorkers: 3,
        setupFiles: ["./src/test/setup.ts"],
        projects: [
            {
                test: {
                    name: "shared",
                    include: sharedTestFiles,
                    isolate: false,
                },
            },
            {
                test: {
                    name: "isolated",
                    include: ["src/**/*.test.{ts,tsx}"],
                    exclude: sharedTestFiles,
                },
            },
        ],
    },
});
