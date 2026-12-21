/// <reference types="node" />
import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import type { SQLInputValue, SQLOutputValue } from "node:sqlite";

import { drizzle } from "drizzle-orm/d1";

import { schema } from "../db/main/index.ts";
import type { MainDatabase } from "./catalog.ts";

const directory = new URL("../db/main/migrations/", import.meta.url);

const migrationFiles = readdirSync(directory)
    .filter((file) => /^\d{4}_.+\.sql$/u.test(file))
    .toSorted();

/** Minimal async D1 adapter for catalog and scheduler SQLite tests. */
export function createMainDatabase(): MainDatabase {
    const sqlite = new DatabaseSync(":memory:");

    for (const file of migrationFiles) {
        for (const statement of readFileSync(
            new URL(file, directory),
            "utf-8"
        ).split("--> statement-breakpoint")) {
            if (statement.trim().length > 0) {
                sqlite.exec(statement);
            }
        }
    }

    const bind = (query: string, parameters: SQLInputValue[]) => ({
        all: () =>
            Promise.resolve({
                results: sqlite.prepare(query).all(...parameters),
                success: true,
            }),
        raw: () => {
            const statement = sqlite.prepare(query);
            const columns = statement.columns().map((column) => column.name);
            const rows = statement.all(...parameters);

            return Promise.resolve(
                rows.map((row: Record<string, SQLOutputValue>) =>
                    columns.map((column) => row[column])
                )
            );
        },
        run: () => {
            sqlite.prepare(query).run(...parameters);

            return Promise.resolve({ success: true });
        },
    });

    const client = {
        prepare: (query: string) => ({
            bind: (...parameters: SQLInputValue[]) => bind(query, parameters),
        }),
    };

    // SAFETY: Drizzle invokes only D1 prepare().bind() in these catalog paths.
    return drizzle(client as never, { schema });
}
