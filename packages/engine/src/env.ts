/**
 * The environment the engine requires from the host Worker.
 *
 * `MAIN_DB` is the D1 catalog. The engine is headless: it serves only its
 * typed API and never reads static assets.
 */
export interface EngineEnv {
    readonly MAIN_DB: D1Database;
}
