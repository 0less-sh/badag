/**
 * The environment the engine requires from the host Worker.
 *
 * `MAIN_DB` is the D1 catalog. `ASSETS` is the host's static-assets binding;
 * the engine uses it to serve the dashboard shell and its UI files at
 * `/_badag/`.
 */
export interface EngineEnv {
    readonly MAIN_DB: D1Database;
    readonly ASSETS: Fetcher;
}
