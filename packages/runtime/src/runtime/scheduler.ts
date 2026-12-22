import { durableObject, getDoStub } from "@cffn/cffn";

import { ensureMainMigrations } from "../db/main/migrate.ts";
import type { RuntimeEnv } from "../env.ts";
import { mainDb } from "./catalog.ts";
import { workflowNamespace } from "./namespace.ts";
import { runName, WorkflowOrchestrator } from "./orchestrator.ts";
import { armSchedulerAlarm, reconcileSchedules } from "./schedule.ts";
import type { ScheduleEffects } from "./schedule.ts";

interface SchedulerVars {
    exclusive: Promise<void>;
}

const effectsOf = (ctx: {
    readonly ctx: DurableObjectState;
    readonly storage: DurableObjectStorage;
}): ScheduleEffects => ({
    deleteAlarm: async () => await ctx.storage.deleteAlarm(),
    setAlarm: async (time) => await ctx.storage.setAlarm(time),
    startRun: async (runId) => {
        const stub = getDoStub(
            WorkflowOrchestrator,
            workflowNamespace(ctx.ctx),
            runName(runId)
        );

        return await stub.start(runId);
    },
});

/**
 * One Scheduler Durable Object per Worker owns the next cron alarm. Each due
 * schedule creates one run for the due slot, then advances its next run time.
 */
export const Scheduler = durableObject({
    vars: (_state, _env: RuntimeEnv): SchedulerVars => ({
        exclusive: Promise.resolve(),
    }),

    methods: {
        async reconcile(ctx, now = Date.now()) {
            await runExclusive(ctx.vars, async () => {
                await ensureMainMigrations(ctx.env.MAIN_DB);
                await reconcileSchedules(mainDb(ctx.env), effectsOf(ctx), now);
            });
        },

        async wake(ctx) {
            await runExclusive(ctx.vars, async () => {
                await ensureMainMigrations(ctx.env.MAIN_DB);
                await armSchedulerAlarm(
                    mainDb(ctx.env),
                    effectsOf(ctx),
                    new Date()
                );
            });
        },
    },

    alarm: async (ctx) => {
        await runExclusive(ctx.vars, async () => {
            await ensureMainMigrations(ctx.env.MAIN_DB);
            await reconcileSchedules(
                mainDb(ctx.env),
                effectsOf(ctx),
                Date.now()
            );
        });
    },
});

const ignoreRejection = async (promise: Promise<unknown>): Promise<void> => {
    try {
        await promise;
    } catch {
        // The caller keeps the original rejection.
    }
};

const runExclusive = <Result>(
    vars: SchedulerVars,
    work: () => Promise<Result>
): Promise<Result> => {
    const result = vars.exclusive.then(work);

    vars.exclusive = ignoreRejection(result);

    return result;
};
