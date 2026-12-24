import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite-plus";

const hostOrigin = process.env.BADAG_API_ORIGIN ?? "http://localhost:5173";

export default defineConfig({
    plugins: [react(), tailwindcss()],

    build: {
        emptyOutDir: true,
        outDir: "dist/app",
        rolldownOptions: {
            output: {
                codeSplitting: {
                    groups: [
                        {
                            name: "react",
                            test: /node_modules[\\/](?:react|react-dom|scheduler)[\\/]/u,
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
        include: ["src/**/*.test.{ts,tsx}"],
        // Tests clean up DOM and globals between files; sharing the jsdom
        // environment per worker avoids re-creating it 22 times.
        isolate: false,
        maxWorkers: 3,
        setupFiles: ["./src/test/setup.ts"],
    },
});
