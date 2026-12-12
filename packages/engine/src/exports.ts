import { defineDurableObject } from "@cffn/cffn";
import { drizzle } from "drizzle-orm/durable-sqlite";
import type { DrizzleSqliteDODatabase } from "drizzle-orm/durable-sqlite";
import { migrate } from "drizzle-orm/durable-sqlite/migrator";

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
    init: async (ctx) => {
        await migrate(ctx.vars.db, migrations);
    },

    methods: {},
});
