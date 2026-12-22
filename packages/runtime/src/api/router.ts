import { getRegistry } from "@badag/sdk";
import type { GraphSpec } from "@badag/sdk";
import { getDoStub } from "@cffn/cffn";
import { implement } from "@orpc/server";

import type { AuthSession } from "../auth/types.ts";
import { SCHEDULER_NAME } from "../constants.ts";
import { constants as mainConstants } from "../db/main/index.ts";
import type { RuntimeEnv } from "../env.ts";
import {
    createRun,
    createSchedule as createScheduleRecord,
    deleteSchedule as deleteScheduleRecord,
    findRun,
    findSchedule,
    finishRunRecord,
    listRuns,
    listSchedules,
    mainDb,
    registerDag,
} from "../runtime/catalog.ts";
import type { DagRunRecord } from "../runtime/catalog.ts";
import { validateCronSchedule } from "../runtime/cron.ts";
import { schedulerNamespace, workflowNamespace } from "../runtime/namespace.ts";
import { runName, WorkflowOrchestrator } from "../runtime/orchestrator.ts";
import { Scheduler } from "../runtime/scheduler.ts";
import type { WorkflowSnapshot } from "../runtime/types.ts";
import { contract } from "./contract.ts";
import type { DagDetail, RunView } from "./types.ts";

/** Bindings and execution context every procedure receives. */
export interface ApiContext {
    readonly env: RuntimeEnv;
    readonly executionCtx: ExecutionContext;
    readonly session: AuthSession | null;
}

const os = implement(contract).$context<ApiContext>();

const toSpec = (spec: GraphSpec): DagDetail["spec"] => ({
    ...spec,
    edges: spec.edges.map((edge) => {
        const copy = { from: edge.from, to: edge.to };

        return edge.label === undefined ? copy : { ...copy, label: edge.label };
    }),
    nodes: spec.nodes.map((node) => ({ ...node, config: { ...node.config } })),
});

const toRunView = (
    run: DagRunRecord,
    workflow: WorkflowSnapshot | null
): RunView => ({
    run: { ...run },
    workflow:
        workflow === null
            ? null
            : {
                  events: workflow.events.map((event) => ({ ...event })),
                  nodes: workflow.nodes.map((node) => ({ ...node })),
                  run: { ...workflow.run },
              },
});

const schedulerStub = (context: ApiContext) =>
    getDoStub(
        Scheduler,
        schedulerNamespace(context.executionCtx),
        SCHEDULER_NAME
    );

/** The runtime's RPC router, bound to the contract. */
export const apiRouter = os.router({
    dags: {
        get: os.dags.get.handler(({ errors, input }) => {
            const entry = getRegistry().byKey.get(input.key);

            if (entry === undefined) {
                throw errors.NOT_FOUND({
                    message: `Unknown DAG "${input.key}"`,
                });
            }

            return {
                description: entry.description,
                key: entry.key,
                spec: toSpec(entry.built.spec),
            };
        }),

        list: os.dags.list.handler(() =>
            getRegistry().list.map(({ built, description, key }) => ({
                description,
                edges: built.spec.edges.length,
                key,
                nodes: built.spec.nodes.length,
                revision: built.spec.revision,
            }))
        ),
    },

    runs: {
        cancel: os.runs.cancel.handler(async ({ context, errors, input }) => {
            const db = mainDb(context.env);
            const run = await findRun(db, input.id);

            if (run === undefined) {
                throw errors.NOT_FOUND({
                    message: `Unknown run "${input.id}"`,
                });
            }

            const stub = getDoStub(
                WorkflowOrchestrator,
                workflowNamespace(context.executionCtx),
                runName(run.id)
            );

            if (run.status !== mainConstants.ENUM_DAG_RUN_STATUS.Running) {
                return toRunView(run, await stub.status());
            }

            const workflow = await stub.cancel();

            if (workflow === null) {
                await finishRunRecord(
                    db,
                    run.id,
                    mainConstants.ENUM_DAG_RUN_STATUS.Cancelled,
                    null
                );
            }

            return toRunView((await findRun(db, run.id)) ?? run, workflow);
        }),

        create: os.runs.create.handler(async ({ context, errors, input }) => {
            const entry = getRegistry().byKey.get(input.key);

            if (entry === undefined) {
                throw errors.NOT_FOUND({
                    message: `Unknown DAG "${input.key}"`,
                });
            }

            const db = mainDb(context.env);
            const revision = await registerDag(db, entry);

            const run = await createRun(db, {
                dagId: revision.dagId,
                input: input.input ?? entry.defaultInput ?? null,
                revisionId: revision.revisionId,
            });

            const stub = getDoStub(
                WorkflowOrchestrator,
                workflowNamespace(context.executionCtx),
                runName(run.id)
            );

            try {
                await stub.start(run.id);
            } catch (error) {
                const message =
                    error instanceof Error ? error.message : String(error);

                await finishRunRecord(
                    db,
                    run.id,
                    mainConstants.ENUM_DAG_RUN_STATUS.Failed,
                    message
                );

                throw errors.INTERNAL_SERVER_ERROR({
                    data: { runId: run.id },
                    message,
                });
            }

            const stored = await findRun(db, run.id);

            return toRunView(
                stored ?? {
                    ...run,
                    dagKey: entry.key,
                    description: entry.description,
                },
                await stub.status()
            );
        }),

        get: os.runs.get.handler(async ({ context, errors, input }) => {
            const db = mainDb(context.env);
            const run = await findRun(db, input.id);

            if (run === undefined) {
                throw errors.NOT_FOUND({
                    message: `Unknown run "${input.id}"`,
                });
            }

            const stub = getDoStub(
                WorkflowOrchestrator,
                workflowNamespace(context.executionCtx),
                runName(run.id)
            );

            return toRunView(run, await stub.status(input.after));
        }),

        list: os.runs.list.handler(async ({ context, input }) => {
            const runs = await listRuns(mainDb(context.env), {
                dagKey: input.dagKey,
                limit: input.limit,
                offset: input.offset,
            });

            return runs.map((run) => ({ ...run }));
        }),
    },

    schedules: {
        create: os.schedules.create.handler(
            async ({ context, errors, input }) => {
                const entry = getRegistry().byKey.get(input.key);

                if (entry === undefined) {
                    throw errors.NOT_FOUND({
                        message: `Unknown DAG "${input.key}"`,
                    });
                }

                const timezone = input.timezone?.trim() ?? "UTC";
                const cron = input.cron.trim();
                const validation = validateCronSchedule(cron, timezone);

                if (!validation.ok) {
                    throw errors.BAD_REQUEST({ message: validation.error });
                }

                const db = mainDb(context.env);
                const revision = await registerDag(db, entry);

                const schedule = await createScheduleRecord(db, {
                    cron,
                    dagId: revision.dagId,
                    input: input.input ?? null,
                    nextRunAt: validation.nextRunAt,
                    timezone,
                });

                try {
                    const stub = schedulerStub(context);
                    await stub.wake();
                } catch (error) {
                    await deleteScheduleRecord(db, schedule.id);

                    throw errors.INTERNAL_SERVER_ERROR({
                        data: { scheduleId: schedule.id },
                        message:
                            error instanceof Error
                                ? error.message
                                : String(error),
                    });
                }

                return { ...schedule };
            }
        ),
        delete: os.schedules.delete.handler(
            async ({ context, errors, input }) => {
                const db = mainDb(context.env);
                const existing = await findSchedule(db, input.id);

                if (existing === undefined) {
                    throw errors.NOT_FOUND({
                        message: `Unknown schedule "${input.id}"`,
                    });
                }

                await deleteScheduleRecord(db, input.id);
                await schedulerStub(context).wake();

                return { ...existing };
            }
        ),
        list: os.schedules.list.handler(async ({ context, input }) => {
            const schedules = await listSchedules(
                mainDb(context.env),
                input.dagKey
            );

            return schedules.map((schedule) => ({ ...schedule }));
        }),
    },
});
