import { getRegistry } from "@badag/sdk";
import { durableObject, getDoStub } from "@cffn/cffn";
import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/durable-sqlite";
import { migrate } from "drizzle-orm/durable-sqlite/migrator";

import {
    schema as mainSchema,
    constants as mainConstants,
} from "../db/main/index.ts";
import { ensureMainMigrations } from "../db/main/migrate.ts";
import { applyMigrations } from "../db/orchestrator/apply-migrations.ts";
import {
    schema as orchestratorSchema,
    constants as workflowConstants,
} from "../db/orchestrator/index.ts";
import migrations from "../db/orchestrator/migrations/migrations.ts";
import type { RuntimeEnv } from "../env.ts";
import {
    acceptRunEvents,
    handleSocketMessage,
    publishEvent,
} from "../stream/hub.ts";
import {
    createRun,
    finishRunRecord,
    findRun,
    findRunSpec,
    mainDb,
    registerDag,
} from "./catalog.ts";
import { workflowNamespace } from "./namespace.ts";
import type { OrchestratorContext, OrchestratorVars } from "./namespace.ts";
import {
    advanceWorkflow,
    cancelWorkflow,
    failWorkflow,
    getSnapshot,
    startWorkflow,
} from "./runtime.ts";
import type { WorkflowHooks } from "./types.ts";
import { errorMessage } from "./values.ts";

const MAX_TRIGGER_DEPTH = 8;

const latestMigrationTag = migrations.journal.entries.at(-1)?.tag;

/** A workflow run's Durable Object name is derived from its main-db id. */
export const runName = (runId: number) => `run-${runId}`;

const contextHooks = (ctx: OrchestratorContext): WorkflowHooks => ({
    childStatus: async (childRunId) => {
        const stub = getDoStub(
            WorkflowOrchestrator,
            workflowNamespace(ctx.ctx),
            runName(childRunId)
        );

        const snapshot = await stub.status();

        if (snapshot === null) {
            return null;
        }

        return {
            error: snapshot.run.error,
            output: snapshot.run.output,
            runId: snapshot.run.id,
            status: snapshot.run.status,
        };
    },

    finishRun: async (runId, status, error, output) => {
        await ensureMainMigrations(ctx.env.MAIN_DB);
        await finishRunRecord(mainDb(ctx.env), runId, status, error, output);
    },

    now: () => Date.now(),

    publish: (event) => {
        publishEvent(ctx, event);
    },

    trigger: async (dagKey, parentRunId, parentTaskKey) => {
        const entry = getRegistry().byKey.get(dagKey);

        if (entry === undefined) {
            throw new Error(`Trigger targets an unknown DAG "${dagKey}"`);
        }

        await ensureMainMigrations(ctx.env.MAIN_DB);

        const db = mainDb(ctx.env);

        const [existing] = await db
            .select({ id: mainSchema.dagRuns.id })
            .from(mainSchema.dagRuns)
            .where(
                and(
                    eq(mainSchema.dagRuns.parentDagRunId, parentRunId),
                    eq(mainSchema.dagRuns.parentTaskKey, parentTaskKey)
                )
            )
            .limit(1);

        let childId: number;

        if (existing === undefined) {
            const [parent] = await db
                .select({ depth: mainSchema.dagRuns.depth })
                .from(mainSchema.dagRuns)
                .where(eq(mainSchema.dagRuns.id, parentRunId))
                .limit(1);

            if (parent === undefined) {
                throw new Error(`Parent run ${parentRunId} does not exist`);
            }

            if (parent.depth >= MAX_TRIGGER_DEPTH) {
                throw new Error(
                    `Trigger depth ${parent.depth} exceeds the ${MAX_TRIGGER_DEPTH} limit`
                );
            }

            const revision = await registerDag(db, entry);

            const child = await createRun(db, {
                dagId: revision.dagId,
                depth: parent.depth + 1,
                parentDagRunId: parentRunId,
                parentTaskKey,
                revisionId: revision.revisionId,
                triggerType: mainConstants.ENUM_DAG_RUN_TRIGGER.Event,
            });

            childId = child.id;
        } else {
            childId = existing.id;
        }

        // Repeating `start` is idempotent: it covers a crash between creating
        // the child row and starting its orchestrator.
        const stub = getDoStub(
            WorkflowOrchestrator,
            workflowNamespace(ctx.ctx),
            runName(childId)
        );

        await stub.start(childId);

        return childId;
    },
});

const start = async (ctx: OrchestratorContext, runId: number) => {
    const existing = await getSnapshot(ctx.vars.db);

    if (existing !== null) {
        // A crash after materialization and before arming the alarm would
        // otherwise leave the run suspended with no wake-up.
        if (
            existing.run.status === workflowConstants.ENUM_RUN_STATUS.Running &&
            (await ctx.storage.getAlarm()) === null
        ) {
            await ctx.storage.setAlarm(Date.now());
        }

        return existing;
    }

    await ensureMainMigrations(ctx.env.MAIN_DB);

    const db = mainDb(ctx.env);
    const record = await findRun(db, runId);

    if (record === undefined) {
        throw new Error(`Run ${runId} does not exist`);
    }

    const spec = await findRunSpec(db, runId);

    if (spec === undefined) {
        throw new Error(`Run ${runId} has no stored revision`);
    }

    const entry = getRegistry().byKey.get(record.dagKey);

    if (entry === undefined) {
        throw new Error(
            `DAG "${record.dagKey}" is not registered in this Worker`
        );
    }

    if (entry.built.spec.revision !== spec.revision) {
        throw new Error(
            `DAG "${record.dagKey}" is at revision ${entry.built.spec.revision}, but run ${runId} pinned ${spec.revision}`
        );
    }

    const hooks = contextHooks(ctx);

    const snapshot = await startWorkflow({
        dagKey: record.dagKey,
        db: ctx.vars.db,
        hooks,
        input: record.input,
        revision: spec.revision,
        runId,
        spec,
    });

    await ctx.storage.setAlarm(Date.now());

    return snapshot;
};

const advance = async (ctx: OrchestratorContext): Promise<void> => {
    const snapshot = await getSnapshot(ctx.vars.db);

    if (
        snapshot === null ||
        snapshot.run.status !== workflowConstants.ENUM_RUN_STATUS.Running
    ) {
        return;
    }

    const hooks = contextHooks(ctx);
    const entry = getRegistry().byKey.get(snapshot.run.dagKey);

    if (entry === undefined) {
        await failWorkflow(
            ctx.vars.db,
            hooks,
            `DAG "${snapshot.run.dagKey}" is no longer registered`
        );

        return;
    }

    if (entry.built.spec.revision !== snapshot.run.revision) {
        await failWorkflow(
            ctx.vars.db,
            hooks,
            `DAG "${snapshot.run.dagKey}" no longer provides revision ${snapshot.run.revision}`
        );

        return;
    }

    const result = await advanceWorkflow(
        ctx.vars.db,
        entry.built.implementations,
        hooks
    );

    if (result.nextWakeAt !== null) {
        await ctx.storage.setAlarm(result.nextWakeAt);
    }
};

export const WorkflowOrchestrator = durableObject({
    vars: (state, _env: RuntimeEnv): OrchestratorVars => {
        let tail: Promise<unknown> = Promise.resolve();

        return {
            db: drizzle(state.storage, { schema: orchestratorSchema }),
            exclusive: (work) => {
                const result = tail.then(work);

                tail = result.then(() => null).catch(() => null);

                return result;
            },
        };
    },

    fetch: async (ctx, request) => {
        if (request.headers.get("Upgrade") !== "websocket") {
            return Response.json(
                { error: "Expected a WebSocket" },
                { status: 426 }
            );
        }

        return await acceptRunEvents(ctx, request);
    },

    // Runs inside `blockConcurrencyWhile` before any RPC or alarm.
    init: async (ctx) => {
        await applyMigrations(ctx.storage, latestMigrationTag, async () => {
            await migrate(ctx.vars.db, migrations);
        });
    },

    methods: {
        async start(ctx, runId: number) {
            return await ctx.vars.exclusive(
                async () => await start(ctx, runId)
            );
        },

        async status(ctx, after?: number) {
            return await ctx.vars.exclusive(
                async () => await getSnapshot(ctx.vars.db, after)
            );
        },

        async cancel(ctx) {
            return await ctx.vars.exclusive(async () => {
                const snapshot = await cancelWorkflow(
                    ctx.vars.db,
                    contextHooks(ctx)
                );

                await ctx.storage.deleteAlarm();

                return snapshot;
            });
        },
    },

    websocket: {
        message: (_ctx, socket) => {
            handleSocketMessage(socket);
        },
    },

    alarm: async (ctx) => {
        await ctx.vars.exclusive(async () => {
            try {
                await advance(ctx);
            } catch (error) {
                await failWorkflow(
                    ctx.vars.db,
                    contextHooks(ctx),
                    errorMessage(error)
                );
            }
        });
    },
});
