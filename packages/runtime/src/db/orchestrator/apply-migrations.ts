// Durable Object storage key recording the latest migration tag this database
// has applied.
export const ORCHESTRATOR_MIGRATION_KEY = "orchestrator:applied-migration";

interface MigrationStorage {
    readonly get: (key: string) => Promise<unknown>;
    readonly put: (key: string, value: string) => Promise<void>;
}

/**
 * Runs `run` only when `latestTag` differs from the tag the storage last
 * recorded. Drizzle skips migrations it has already applied, but this marker
 * keeps a restarted instance from opening the migrator transaction at all.
 */
export async function applyMigrations(
    storage: MigrationStorage,
    latestTag: string | undefined,
    run: () => Promise<void>
): Promise<void> {
    if (latestTag === undefined) {
        return;
    }

    if ((await storage.get(ORCHESTRATOR_MIGRATION_KEY)) === latestTag) {
        return;
    }

    await run();
    await storage.put(ORCHESTRATOR_MIGRATION_KEY, latestTag);
}
