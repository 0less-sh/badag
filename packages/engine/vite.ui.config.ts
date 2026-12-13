import react from "@vitejs/plugin-react";
import { defineConfig } from "vite-plus";

export default defineConfig({
    base: "/_badag/",
    build: {
        emptyOutDir: true,
        outDir: "../ui-dist",
    },
    plugins: [react()],
    root: "ui",
});
