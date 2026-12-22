import { D1_MIGRATIONS_TABLE } from "../../constants.ts";
import migrations from "./migrations/migrations.ts";

const BREAKPOINT = "--> statement-breakpoint";

interface MainMigration {
    readonly name: string;
    readonly sql: string;
}

// SAFETY: the generated migrations module exposes one SQL string per journal
// entry under `m0000`-style keys; entries are validated below before use.
const migrationSql = migrations.migrations as Readonly<Record<string, string>>;

/** Every bundled main-database migration, in journal order. */
export const MAIN_MIGRATIONS: readonly MainMigration[] =
    migrations.journal.entries.map((entry) => {
        const key = `m${String(entry.idx).padStart(4, "0")}`;
        const sql = migrationSql[key];

        if (sql === undefined) {
            throw new Error(
                `Main migration "${entry.tag}" (${key}) is missing its SQL`
            );
        }

        // Wrangler and cf record files by `<tag>.sql`; stay compatible so
        // local `cf d1 migrations apply` and runtime migrations never double-apply.
        return { name: `${entry.tag}.sql`, sql };
    });

const migrationTable = `"${D1_MIGRATIONS_TABLE}"`;

const createMigrationTable = `CREATE TABLE IF NOT EXISTS ${migrationTable}(
	id         INTEGER PRIMARY KEY AUTOINCREMENT,
	name       TEXT UNIQUE,
	applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
);`;

const splitStatements = (sql: string): readonly string[] =>
    sql
        .split(BREAKPOINT)
        .map((statement) => statement.trim())
        .filter((statement) => statement.length > 0);

const readApplied = async (database: D1Database): Promise<Set<string>> => {
    const result = await database
        .prepare(`SELECT name FROM ${migrationTable} ORDER BY id`)
        .all<{ name: string }>();

    return new Set((result.results ?? []).map((row) => row.name));
};

/**
 * Apply every pending main-database migration to `database`.
 *
 * Each migration's statements and its `d1_migrations` row run in one D1 batch,
 * so a migration is either fully applied and recorded or fully rolled back. If
 * another isolate applies the same migration first, the batch fails and the
 * bookkeeping table shows it applied; that race resolves as success.
 */
export async function applyMainMigrations(
    database: D1Database
): Promise<readonly string[]> {
    await database.prepare(createMigrationTable).run();

    let applied = await readApplied(database);
    const newlyApplied: string[] = [];

    for (const migration of MAIN_MIGRATIONS) {
        if (applied.has(migration.name)) {
            continue;
        }

        const statements = splitStatements(migration.sql);

        const batch = [
            ...statements.map((statement) => database.prepare(statement)),
            database
                .prepare(`INSERT INTO ${migrationTable} (name) VALUES (?)`)
                .bind(migration.name),
        ];

        try {
            // oxlint-disable-next-line eslint/no-await-in-loop -- migrations run in order.
            await database.batch(batch);
            applied.add(migration.name);
            newlyApplied.push(migration.name);
        } catch (error) {
            // oxlint-disable-next-line eslint/no-await-in-loop -- read the updated bookkeeping after a race.
            applied = await readApplied(database);

            if (!applied.has(migration.name)) {
                throw error;
            }
        }
    }

    return newlyApplied;
}

// The bundled migration list is fixed for an isolate's lifetime, so a
// successful check does not need to repeat on every request.
const ready = new WeakMap<D1Database, Promise<void>>();

/** Ensure `database` has every bundled main migration applied, once per isolate. */
export function ensureMainMigrations(database: D1Database): Promise<void> {
    const existing = ready.get(database);

    if (existing !== undefined) {
        return existing;
    }

    const applying = (async () => {
        await applyMainMigrations(database);
    })();

    ready.set(database, applying);
    void applying.catch(() => {
        if (ready.get(database) === applying) {
            ready.delete(database);
        }
    });

    return applying;
}
