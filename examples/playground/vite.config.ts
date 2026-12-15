import { badagDashboard } from "@badag/dashboard/vite";
import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite-plus";

export default defineConfig({
    plugins: [badagDashboard(), cloudflare()],
});
