import type { Plugin } from "vite";

export interface BadagDashboardOptions {
    /** Directory containing the built dashboard. Defaults to this package's `dist/app`. */
    readonly directory?: string;
}

/**
 * Serve and emit the prebuilt Badag dashboard from a Worker host.
 *
 * Dev: serves the built dashboard at the host root and falls back to
 * `index.html` for client routes. `/api/*` passes through to the Worker.
 * Build: emits the dashboard files into the client environment's asset output,
 * so the host's static assets routing serves them.
 */
export function badagDashboard(options?: BadagDashboardOptions): Plugin;
