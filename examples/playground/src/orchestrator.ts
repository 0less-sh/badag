import { schema } from "@badag/engine/db/orchestrator";
import type { constants } from "@badag/engine/db/orchestrator";
import migrations from "@badag/engine/db/orchestrator/migrations";
import { defineDurableObject } from "@cffn/cffn";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/durable-sqlite";
import type { DrizzleSqliteDODatabase } from "drizzle-orm/durable-sqlite";
import { migrate } from "drizzle-orm/durable-sqlite/migrator";

import type { Env } from "./env.ts";

export interface CreateTaskRequest {
    readonly dagRunId: number;
    readonly taskKey: string;
    readonly input?: Record<string, unknown>;
}

export interface UpdateTaskStatusRequest {
    readonly id: number;
    readonly status: (typeof constants.LIST_TASK_EXECUTION_STATUS)[number];
}

interface OrchestratorVars {
    readonly db: DrizzleSqliteDODatabase<typeof schema>;
}

export const Orchestrator = defineDurableObject({
    // A Drizzle handle is not structured-cloneable, so it uses the factory
    // form instead of a plain `vars` value.
    vars: (state, _env: Env): OrchestratorVars => ({
        db: drizzle(state.storage, { schema }),
    }),

    // Runs inside `blockConcurrencyWhile` before any RPC method.
    init: async (ctx) => {
        await migrate(ctx.vars.db, migrations);
    },

    methods: {
        async listTasks(ctx, dagRunId: number) {
            return await ctx.vars.db
                .select()
                .from(schema.taskExecutions)
                .where(eq(schema.taskExecutions.dagRunId, dagRunId))
                .orderBy(schema.taskExecutions.id);
        },

        async createTask(ctx, request: CreateTaskRequest) {
            const [row] = await ctx.vars.db
                .insert(schema.taskExecutions)
                .values({
                    dagRunId: request.dagRunId,
                    taskKey: request.taskKey,
                    input: request.input,
                })
                .returning();

            return row;
        },

        async updateTaskStatus(ctx, request: UpdateTaskStatusRequest) {
            const [row] = await ctx.vars.db
                .update(schema.taskExecutions)
                .set({ status: request.status, updatedAt: new Date() })
                .where(eq(schema.taskExecutions.id, request.id))
                .returning();

            return row;
        },
    },
});
