/**
 * The environment the runtime requires from the host Worker.
 *
 * `MAIN_DB` is the D1 catalog. The runtime is headless: it serves only its
 * typed API and never reads static assets.
 */
export interface RuntimeEnv {
    readonly MAIN_DB: D1Database;
    readonly BADAG_SETUP_KEY?: string;
    readonly BETTER_AUTH_SECRET?: string;
}
