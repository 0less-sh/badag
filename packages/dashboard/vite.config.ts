import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite-plus";

const hostOrigin = process.env.BADAG_API_ORIGIN ?? "http://localhost:5173";

export default defineConfig({
    plugins: [react(), tailwindcss()],

    build: {
        emptyOutDir: true,
        outDir: "dist/app",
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

    pack: {
        entry: { vite: "./plugin/vite.ts" },
        outDir: "dist/plugin",
        dts: false,
        platform: "node",
    },

    test: {
        include: ["src/**/*.test.ts"],
    },
});
