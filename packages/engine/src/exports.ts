import { defineDurableObject } from "@cffn/cffn";
import { drizzle } from "drizzle-orm/durable-sqlite";
import type { DrizzleSqliteDODatabase } from "drizzle-orm/durable-sqlite";
import { migrate } from "drizzle-orm/durable-sqlite/migrator";

import { applyMigrations } from "./db/orchestrator/apply-migrations.ts";
import { schema } from "./db/orchestrator/index.ts";
import migrations from "./db/orchestrator/migrations/migrations.ts";

interface TaskOrchestratorVars {
    readonly db: DrizzleSqliteDODatabase<typeof schema>;
}

export const TaskOrchestrator = defineDurableObject({
    // A Drizzle handle is not structured-cloneable, so it uses the factory
    // form instead of a plain `vars` value.
    vars: (state): TaskOrchestratorVars => ({
        db: drizzle(state.storage, { schema }),
    }),

    // Runs inside `blockConcurrencyWhile` before any RPC method.
    init: async ({ storage, vars }) => {
        await applyMigrations(
            storage,
            migrations.journal.entries.at(-1)?.tag,
            () => migrate(vars.db, migrations)
        );
    },

    methods: {},
});
