import { describe, expect, it } from "vite-plus/test";

import {
    applyMainMigrations,
    ensureMainMigrations,
    MAIN_MIGRATIONS,
} from "./migrate.ts";
import { createTestD1Database } from "./test-d1.ts";

const migrationNames = async (database: D1Database): Promise<string[]> => {
    const result = await database
        .prepare("SELECT name FROM d1_migrations ORDER BY id")
        .all<{ name: string }>();

    return (result.results ?? []).map((row) => row.name);
};

const tableNames = async (database: D1Database): Promise<Set<string>> => {
    const result = await database
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
        .all<{ name: string }>();

    return new Set((result.results ?? []).map((row) => row.name));
};

describe("main database migrations", () => {
    it("applies every bundled migration to a fresh database", async () => {
        const database = createTestD1Database();

        const applied = await applyMainMigrations(database);
        const names = await migrationNames(database);
        const tables = await tableNames(database);

        expect(applied).toStrictEqual(
            MAIN_MIGRATIONS.map((migration) => migration.name)
        );
        expect(names).toStrictEqual(
            MAIN_MIGRATIONS.map((migration) => migration.name)
        );
        expect({
            authSetup: tables.has("auth_setup"),
            dags: tables.has("dags"),
            rateLimit: tables.has("rate_limit"),
            session: tables.has("session"),
            user: tables.has("user"),
        }).toStrictEqual({
            authSetup: true,
            dags: true,
            rateLimit: true,
            session: true,
            user: true,
        });
    });

    it("is idempotent and does not rewrite bookkeeping", async () => {
        const database = createTestD1Database();

        await applyMainMigrations(database);

        const before = await database
            .prepare("SELECT applied_at FROM d1_migrations ORDER BY id")
            .all();

        const second = await applyMainMigrations(database);

        const after = await database
            .prepare("SELECT applied_at FROM d1_migrations ORDER BY id")
            .all();

        expect(second).toStrictEqual([]);
        expect(after).toStrictEqual(before);
    });

    it("rolls back a failed migration and leaves no bookkeeping row", async () => {
        const database = createTestD1Database();

        // The auth migration creates `user`; a conflicting pre-existing table
        // fails that batch after its earlier statements ran.
        await database.prepare("CREATE TABLE user (id text)").run();

        await expect(applyMainMigrations(database)).rejects.toThrow(
            /already exists/u
        );

        const names = await migrationNames(database);
        const tables = await tableNames(database);
        const failedName = MAIN_MIGRATIONS.at(-1)?.name ?? "";

        expect(names).not.toContain(failedName);
        expect(tables.has("account")).toBeFalsy();
        expect(tables.has("auth_setup")).toBeFalsy();
    });

    it("memoizes a successful check per database binding", async () => {
        const database = createTestD1Database();

        await ensureMainMigrations(database);
        await ensureMainMigrations(database);

        await expect(migrationNames(database)).resolves.toHaveLength(
            MAIN_MIGRATIONS.length
        );
    });
});
