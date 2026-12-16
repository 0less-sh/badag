import { badag } from "@badag/vite-plugin";
import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite-plus";

export default defineConfig({
    plugins: [badag(), cloudflare()],
});
