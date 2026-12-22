/// <reference types="node" />
// oxlint-disable anti-slop/no-chained-type-assertions, anti-slop/no-runtime-typeof, anti-slop/no-unknown-parameters, anti-slop/require-safety-comment-for-type-assertion -- this D1 test adapter mirrors Cloudflare's untyped binding boundary.
import { DatabaseSync } from "node:sqlite";
import type { SQLInputValue, SQLOutputValue } from "node:sqlite";

const toSqlValue = (value: unknown): SQLInputValue => {
    if (value === undefined) {
        return null;
    }

    if (typeof value === "boolean") {
        return value ? 1 : 0;
    }

    return value as SQLInputValue;
};

class TestD1Statement {
    private readonly sqlite: DatabaseSync;
    private readonly query: string;
    private readonly parameters: readonly unknown[];

    constructor(
        sqlite: DatabaseSync,
        query: string,
        parameters: readonly unknown[] = []
    ) {
        this.sqlite = sqlite;
        this.query = query;
        this.parameters = parameters;
    }

    bind(...values: readonly unknown[]) {
        return new TestD1Statement(this.sqlite, this.query, values);
    }

    async all<Row = Record<string, unknown>>() {
        const statement = this.sqlite.prepare(this.query);

        const [rawRows, changes, lastRowId] = await Promise.all([
            Promise.resolve(
                statement.all(...this.parameters.map(toSqlValue)) as Record<
                    string,
                    SQLOutputValue
                >[]
            ),
            Promise.resolve(
                this.sqlite.prepare("SELECT changes() AS changes").get()
            ),
            Promise.resolve(
                this.sqlite.prepare("SELECT last_insert_rowid() AS id").get()
            ),
        ]);

        const rows = rawRows.map((row) => ({ ...row })) as Row[];

        return {
            meta: {
                changes: Number(changes?.changes ?? 0),
                last_row_id: Number(lastRowId?.id ?? 0),
            },
            results: rows,
            success: true,
        };
    }

    async run() {
        const statement = this.sqlite.prepare(this.query);
        const result = statement.run(...this.parameters.map(toSqlValue));

        return {
            meta: {
                changes: Number(result.changes),
                last_row_id: Number(result.lastInsertRowid),
            },
            results: [],
            success: true,
        };
    }

    async first<Value = unknown>(column?: string): Promise<Value | null> {
        const { results } = await this.all<Record<string, unknown>>();
        const [row] = results;

        if (row === undefined) {
            return null;
        }

        if (column === undefined) {
            return row as Value;
        }

        return (row[column] ?? null) as Value;
    }

    async raw<Value = unknown[]>() {
        const statement = this.sqlite.prepare(this.query);
        const columns = statement.columns().map((column) => column.name);

        const rows = statement.all(
            ...this.parameters.map(toSqlValue)
        ) as Record<string, SQLOutputValue>[];

        return rows.map(
            (row) =>
                columns.map((column) => row[column] ?? null) as unknown as Value
        );
    }
}

class TestD1Database {
    private readonly sqlite = new DatabaseSync(":memory:");

    prepare(query: string) {
        return new TestD1Statement(this.sqlite, query);
    }

    async batch(statements: readonly TestD1Statement[]) {
        this.sqlite.exec("BEGIN");
        const results: unknown[] = [];

        try {
            for (const statement of statements) {
                // oxlint-disable-next-line eslint/no-await-in-loop -- D1 batch runs statements in order.
                results.push(await statement.all());
            }

            this.sqlite.exec("COMMIT");
        } catch (error) {
            this.sqlite.exec("ROLLBACK");
            throw error;
        }

        return results;
    }

    async exec(query: string) {
        this.sqlite.exec(query);

        return { count: 1, duration: 0 };
    }

    async dump() {
        return new ArrayBuffer(0);
    }
}

/** Real SQLite in-memory D1 stand-in for runtime tests. */
export const createTestD1Database = (): D1Database =>
    // SAFETY: the test adapter implements the D1 methods the runtime and
    // Better Auth adapter call; D1-specific extras are unused.
    new TestD1Database() as unknown as D1Database;
