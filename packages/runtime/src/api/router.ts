import { getRegistry } from "@badag/sdk";
import type { DagSchedule, GraphSpec } from "@badag/sdk";
import { getDoStub } from "@cffn/cffn";
import { implement } from "@orpc/server";

import { constants as mainConstants } from "../db/main/index.ts";
import type { RuntimeEnv } from "../env.ts";
import {
    createRun,
    findRun,
    finishRunRecord,
    listRuns,
    mainDb,
    registerDag,
} from "../runtime/catalog.ts";
import type { DagRunRecord } from "../runtime/catalog.ts";
import { workflowNamespace } from "../runtime/namespace.ts";
import { runName, WorkflowOrchestrator } from "../runtime/orchestrator.ts";
import type { WorkflowSnapshot } from "../runtime/types.ts";
import { contract } from "./contract.ts";
import type { DagDetail, RunView } from "./types.ts";

/** Bindings and execution context every procedure receives. */
export interface ApiContext {
    readonly env: RuntimeEnv;
    readonly executionCtx: ExecutionContext;
}

const os = implement(contract).$context<ApiContext>();

const isScheduleList = (
    value: DagSchedule | readonly DagSchedule[]
): value is readonly DagSchedule[] => Array.isArray(value);

interface ScheduleCopy {
    catchUp?: DagSchedule["catchUp"];
    cron: string;
    input?: Record<string, unknown>;
    timezone?: string;
}

const copySchedule = (schedule: DagSchedule) => {
    const copy: ScheduleCopy = { cron: schedule.cron };

    if (schedule.catchUp !== undefined) {
        copy.catchUp = schedule.catchUp;
    }

    if (schedule.input !== undefined) {
        copy.input = { ...schedule.input };
    }

    if (schedule.timezone !== undefined) {
        copy.timezone = schedule.timezone;
    }

    return copy;
};

const toSchedule = (
    schedule: DagSchedule | readonly DagSchedule[] | undefined
) => {
    if (schedule === undefined) {
        return;
    }

    return isScheduleList(schedule)
        ? schedule.map(copySchedule)
        : copySchedule(schedule);
};

const toScheduleFields = (
    schedule: DagSchedule | readonly DagSchedule[] | undefined
) => {
    const value = toSchedule(schedule);

    return value === undefined ? {} : { schedule: value };
};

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
): RunView => {
    const { schedule, ...runFields } = run;

    return {
        run: { ...runFields, ...toScheduleFields(schedule) },
        workflow:
            workflow === null
                ? null
                : {
                      events: workflow.events.map((event) => ({ ...event })),
                      nodes: workflow.nodes.map((node) => ({ ...node })),
                      run: { ...workflow.run },
                  },
    };
};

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
                ...toScheduleFields(entry.schedule),
                spec: toSpec(entry.built.spec),
            };
        }),

        list: os.dags.list.handler(() =>
            getRegistry().list.map(({ built, description, key, schedule }) => ({
                description,
                edges: built.spec.edges.length,
                key,
                nodes: built.spec.nodes.length,
                revision: built.spec.revision,
                ...toScheduleFields(schedule),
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

            return runs.map((run) => {
                const { schedule, ...runFields } = run;

                return { ...runFields, ...toScheduleFields(schedule) };
            });
        }),
    },
});
