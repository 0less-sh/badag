import { defineDurableObject } from "@cffn/cffn";
import { drizzle } from "drizzle-orm/durable-sqlite";
import { migrate } from "drizzle-orm/durable-sqlite/migrator";

import { applyMigrations } from "./db/orchestrator/apply-migrations.ts";
import { schema } from "./db/orchestrator/index.ts";
import migrations from "./db/orchestrator/migrations/migrations.ts";

export const TaskOrchestrator = defineDurableObject({
    // A Drizzle handle is not structured-cloneable, so it uses the factory
    // form instead of a plain `vars` value.
    vars(ctx) {
        return {
            db: drizzle(ctx.storage, { schema }),
        };
    },

    // Runs inside `blockConcurrencyWhile` before any RPC method.
    async init({ storage, vars }) {
        await applyMigrations(
            storage,
            migrations.journal.entries.at(-1)?.tag,
            () => migrate(vars.db, migrations)
        );
    },

    methods: {},
});
