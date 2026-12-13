import { getRegistry } from "@badag/sdk";
import { getDoStub } from "@cffn/cffn";
import { implement } from "@orpc/server";

import { constants as mainConstants } from "../db/main/index.ts";
import type { EngineEnv } from "../env.ts";
import {
    createRun,
    findRun,
    finishRunRecord,
    listRuns,
    mainDb,
    registerDag,
} from "../runtime/catalog.ts";
import { workflowNamespace } from "../runtime/namespace.ts";
import { runName, WorkflowOrchestrator } from "../runtime/orchestrator.ts";
import { contract } from "./contract.ts";

/** Bindings and execution context every procedure receives. */
export interface ApiContext {
    readonly env: EngineEnv;
    readonly executionCtx: ExecutionContext;
}

const os = implement(contract).$context<ApiContext>();

/** The engine's RPC router, bound to the contract. */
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
                findings: entry.findings,
                key: entry.key,
                schedule: entry.schedule,
                spec: entry.built.spec,
            };
        }),

        list: os.dags.list.handler(() =>
            getRegistry().list.map(
                ({ built, description, findings, key, schedule }) => ({
                    description,
                    edges: built.spec.edges.length,
                    findings,
                    key,
                    nodes: built.spec.nodes.length,
                    revision: built.spec.revision,
                    schedule,
                })
            )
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

            if (run.status !== mainConstants.ENUM_DAG_RUN_STATUS.Running) {
                return { run, workflow: null };
            }

            const stub = getDoStub(
                WorkflowOrchestrator,
                workflowNamespace(context.executionCtx),
                runName(run.id)
            );

            const workflow = await stub.cancel();

            if (workflow === null) {
                await finishRunRecord(db, run.id, "cancelled", null);
            }

            return { run: (await findRun(db, run.id)) ?? run, workflow };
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

                await finishRunRecord(db, run.id, "failed", message);

                throw errors.INTERNAL_SERVER_ERROR({
                    data: { runId: run.id },
                    message,
                });
            }

            const stored = await findRun(db, run.id);

            return {
                run: stored ?? {
                    ...run,
                    dagKey: entry.key,
                    description: entry.description,
                },
                workflow: await stub.status(),
            };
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

            return { run, workflow: await stub.status() };
        }),

        list: os.runs.list.handler(async ({ context, input }) =>
            listRuns(mainDb(context.env), input.dagKey)
        ),
    },
});
