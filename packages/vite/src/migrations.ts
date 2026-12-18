import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";

const LOCAL_DATABASE_ID = "00000000-0000-4000-8000-000000000000";
const RUNTIME_MIGRATIONS = "@badag/runtime/db/main/migrations/migrations";

const execFileAsync = promisify(execFile);

interface LocalMigration {
    readonly name: string;
    readonly sql: string;
}

interface MigrationJournalEntry {
    readonly idx: number;
    readonly tag: string;
}

interface RuntimeMigrations {
    readonly journal: { readonly entries: readonly MigrationJournalEntry[] };
    readonly migrations: Readonly<Record<string, string>>;
}

interface PackageManifest {
    readonly bin?: string | Readonly<Record<string, string>>;
}

const isString = (value: unknown): value is string => typeof value === "string";

const resolveFrom = (root: string, specifier: string): string =>
    createRequire(path.join(root, "package.json")).resolve(specifier);

const resolveCfBinary = (root: string): string => {
    const manifestPath = resolveFrom(root, "cf/package.json");

    // SAFETY: package.json is generated package metadata; only `bin` is read.
    const manifest = JSON.parse(
        readFileSync(manifestPath, "utf-8")
    ) as PackageManifest;

    const bin = isString(manifest.bin) ? manifest.bin : manifest.bin?.cf;

    if (bin === undefined) {
        throw new Error('Package cf does not expose a "cf" binary');
    }

    return path.resolve(path.dirname(manifestPath), bin);
};

const loadLocalMigrations = async (
    root: string
): Promise<readonly LocalMigration[]> => {
    const migrationsPath = resolveFrom(root, RUNTIME_MIGRATIONS);

    // Dynamic import: the module is resolved from the host project's installed
    // @badag/runtime package at runtime.
    // SAFETY: @badag/runtime/db/main/migrations/migrations declares this default
    // journal and SQL map.
    const { default: runtimeMigrations } = (await import(
        pathToFileURL(migrationsPath).href
    )) as { readonly default: RuntimeMigrations };

    const { entries } = runtimeMigrations.journal;
    const { migrations } = runtimeMigrations;

    return entries.map((entry) => {
        const key = `m${String(entry.idx).padStart(4, "0")}`;

        if (!(key in migrations)) {
            throw new Error(
                `@badag/runtime migration "${entry.tag}" (${key}) is missing its SQL in ${migrationsPath}`
            );
        }

        return { name: `${entry.tag}.sql`, sql: migrations[key] };
    });
};

const runCf = async (
    root: string,
    args: readonly string[]
): Promise<string> => {
    const binary = resolveCfBinary(root);

    try {
        const { stdout } = await execFileAsync(
            process.execPath,
            [binary, ...args],
            {
                cwd: root,
                encoding: "utf-8",
            }
        );

        return stdout;
    } catch (error) {
        const details = error instanceof Error ? error.message : String(error);

        throw new Error(`Badag local D1 migration failed:\n${details}`, {
            cause: error,
        });
    }
};

const parseAppliedMigrations = (stdout: string): readonly string[] => {
    try {
        // SAFETY: `cf d1 migrations apply` prints a JSON array of applied
        // migration rows; only each row's `name` is read.
        const parsed = JSON.parse(stdout) as readonly {
            readonly name?: unknown;
        }[];

        if (!Array.isArray(parsed)) {
            return [];
        }

        return parsed.flatMap((row) => (isString(row.name) ? [row.name] : []));
    } catch {
        return [];
    }
};

export const applyLocalMigrations = async (
    root: string,
    localDatabaseId?: string
): Promise<readonly string[]> => {
    const migrations = await loadLocalMigrations(root);

    if (migrations.length === 0) {
        return [];
    }

    const directory = mkdtempSync(path.join(tmpdir(), "badag-migrations-"));

    try {
        for (const migration of migrations) {
            writeFileSync(path.join(directory, migration.name), migration.sql);
        }

        const stdout = await runCf(root, [
            "d1",
            "migrations",
            "apply",
            localDatabaseId ?? LOCAL_DATABASE_ID,
            "--local",
            "--dir",
            directory,
        ]);

        return parseAppliedMigrations(stdout);
    } finally {
        rmSync(directory, { force: true, recursive: true });
    }
};
