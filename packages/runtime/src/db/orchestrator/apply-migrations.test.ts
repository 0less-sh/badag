import { describe, expect, it, vi } from "vite-plus/test";

import {
    applyMigrations,
    ORCHESTRATOR_MIGRATION_KEY,
} from "./apply-migrations.ts";

const LATEST_TAG = "0000_nasty_lady_deathstrike";

const createStorage = (appliedTag?: string) => {
    const values = new Map<string, string>();

    if (appliedTag !== undefined) {
        values.set(ORCHESTRATOR_MIGRATION_KEY, appliedTag);
    }

    return {
        get: async (key: string) => values.get(key),
        put: async (key: string, value: string) => {
            values.set(key, value);
        },
        values,
    };
};

describe("orchestrator migration guard", () => {
    it("skips the migrator when the latest tag is already applied", async () => {
        const storage = createStorage(LATEST_TAG);

        const run = vi.fn<() => Promise<void>>(async () => {});

        await applyMigrations(storage, LATEST_TAG, run);

        expect(run).not.toHaveBeenCalled();
        expect(storage.values.get(ORCHESTRATOR_MIGRATION_KEY)).toBe(LATEST_TAG);
    });

    it("runs the migrator and records the latest tag on first apply", async () => {
        const storage = createStorage();

        const run = vi.fn<() => Promise<void>>(async () => {});

        await applyMigrations(storage, LATEST_TAG, run);

        expect(run).toHaveBeenCalledOnce();
        expect(storage.values.get(ORCHESTRATOR_MIGRATION_KEY)).toBe(LATEST_TAG);
    });

    it("records nothing when the migrator throws", async () => {
        const storage = createStorage();

        const run = vi.fn<() => Promise<void>>(async () => {
            throw new Error("migration failed");
        });

        await expect(applyMigrations(storage, LATEST_TAG, run)).rejects.toThrow(
            "migration failed"
        );
        expect(storage.values.has(ORCHESTRATOR_MIGRATION_KEY)).toBeFalsy();
    });
});
