import { getRegistry } from "@badag/sdk";
import type { DagSchedule, GraphSpec, RegisteredDag } from "@badag/sdk";
import { and, desc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import type { DrizzleD1Database } from "drizzle-orm/d1";

import type {
    DagRunTrigger,
    TerminalDagRunStatus,
} from "../db/main/constants.ts";
import { schema, constants as mainConstants } from "../db/main/index.ts";
import type { RuntimeEnv } from "../env.ts";

export type MainDatabase = DrizzleD1Database<typeof schema>;

/** The D1-backed main database. Migrations are applied by `cf`. */
export const mainDb = (env: RuntimeEnv): MainDatabase =>
    drizzle(env.MAIN_DB, { schema });

export interface RegisteredRevision {
    readonly dagId: number;
    readonly revisionId: number;
    readonly revision: string;
}

// D1 accepts at most 100 bound parameters per statement. The catalog inserts
// five columns per task and per edge, so 16 rows (80 parameters) stays safely
// under the limit while still amortizing round trips.
const INSERT_BATCH_ROWS = 16;

/**
 * Upsert one compiled DAG and its current revision.
 *
 * Revisions are immutable, so the tasks and edges are reconciled only through
 * conflict-ignoring inserts; re-registering the same revision is a no-op.
 */
export async function registerDag(
    db: MainDatabase,
    entry: RegisteredDag
): Promise<RegisteredRevision> {
    const { spec } = entry.built;

    await db
        .insert(schema.dags)
        .values({ description: entry.description, name: entry.key })
        .onConflictDoUpdate({
            target: schema.dags.name,
            set: { description: entry.description, updatedAt: new Date() },
        });

    const [dag] = await db
        .select({ id: schema.dags.id })
        .from(schema.dags)
        .where(eq(schema.dags.name, entry.key))
        .limit(1);

    if (dag === undefined) {
        throw new Error(`DAG "${entry.key}" disappeared after upsert`);
    }

    let [revision] = await db
        .insert(schema.dagRevisions)
        .values({ dagId: dag.id, revision: spec.revision, spec })
        .onConflictDoNothing()
        .returning({ id: schema.dagRevisions.id });

    if (revision === undefined) {
        [revision] = await db
            .select({ id: schema.dagRevisions.id })
            .from(schema.dagRevisions)
            .where(
                and(
                    eq(schema.dagRevisions.dagId, dag.id),
                    eq(schema.dagRevisions.revision, spec.revision)
                )
            )
            .limit(1);
    }

    if (revision === undefined) {
        throw new Error(
            `Revision "${spec.revision}" of DAG "${entry.key}" could not be stored`
        );
    }

    const taskRows = spec.nodes.map((node) => ({
        config: node.config,
        dagId: dag.id,
        key: node.key,
        revisionId: revision.id,
        type: node.type,
    }));

    // Writes are ordered so the task rows exist before edges reference them.
    // oxlint-disable-next-line eslint/no-await-in-loop
    for (
        let offset = 0;
        offset < taskRows.length;
        offset += INSERT_BATCH_ROWS
    ) {
        // oxlint-disable-next-line eslint/no-await-in-loop -- statements execute in order.
        await db
            .insert(schema.dagTasks)
            .values(taskRows.slice(offset, offset + INSERT_BATCH_ROWS))
            .onConflictDoNothing();
    }

    const tasks = await db
        .select({ id: schema.dagTasks.id, key: schema.dagTasks.key })
        .from(schema.dagTasks)
        .where(
            and(
                eq(schema.dagTasks.dagId, dag.id),
                eq(schema.dagTasks.revisionId, revision.id)
            )
        );

    const taskIds = new Map(tasks.map((task) => [task.key, task.id] as const));

    const edgeRows = spec.edges.map((edge) => {
        const fromTaskId = taskIds.get(edge.from);
        const toTaskId = taskIds.get(edge.to);

        if (fromTaskId === undefined || toTaskId === undefined) {
            throw new Error(
                `Edge "${edge.from}" -> "${edge.to}" references a task that was not stored`
            );
        }

        return {
            dagId: dag.id,
            fromTaskId,
            label: edge.label ?? "",
            revisionId: revision.id,
            toTaskId,
        };
    });

    // oxlint-disable-next-line eslint/no-await-in-loop
    for (
        let offset = 0;
        offset < edgeRows.length;
        offset += INSERT_BATCH_ROWS
    ) {
        // oxlint-disable-next-line eslint/no-await-in-loop -- statements execute in order.
        await db
            .insert(schema.dagEdges)
            .values(edgeRows.slice(offset, offset + INSERT_BATCH_ROWS))
            .onConflictDoNothing();
    }

    return { dagId: dag.id, revisionId: revision.id, revision: spec.revision };
}

export interface CreateRunOptions {
    readonly dagId: number;
    readonly revisionId: number;
    readonly triggerType?: DagRunTrigger;
    readonly input?: Record<string, unknown> | null;
    readonly parentDagRunId?: number;
    readonly parentTaskKey?: string;
    readonly depth?: number;
}

/** Insert one run row. The returned id is also its orchestrator's name. */
export async function createRun(
    db: MainDatabase,
    options: CreateRunOptions
): Promise<typeof schema.dagRuns.$inferSelect> {
    const [run] = await db
        .insert(schema.dagRuns)
        .values({
            dagId: options.dagId,
            depth: options.depth ?? 0,
            input: options.input ?? null,
            parentDagRunId: options.parentDagRunId,
            parentTaskKey: options.parentTaskKey,
            revisionId: options.revisionId,
            startedAt: new Date(),
            triggerType:
                options.triggerType ??
                mainConstants.ENUM_DAG_RUN_TRIGGER.Manual,
        })
        .returning();

    if (run === undefined) {
        throw new Error("The run row could not be created");
    }

    return run;
}

/** One run joined with the catalog data a caller needs. */
export type DagRunRecord = typeof schema.dagRuns.$inferSelect & {
    readonly dagKey: string;
    readonly description: string | null;
    readonly schedule?: DagSchedule | readonly DagSchedule[];
};

const runSelection = {
    run: schema.dagRuns,
    dagKey: schema.dags.name,
    description: schema.dags.description,
};

interface RunRow {
    run: typeof schema.dagRuns.$inferSelect;
    dagKey: string;
    description: string | null;
}

const scheduleForDag = (key: string) => {
    const entry = getRegistry().byKey.get(key);

    return entry === undefined ? undefined : entry.schedule;
};

const toDagRunRecord = (row: RunRow): DagRunRecord => {
    const schedule = scheduleForDag(row.dagKey);

    const record = {
        ...row.run,
        dagKey: row.dagKey,
        description: row.description,
    };

    return schedule === undefined ? record : { ...record, schedule };
};

export async function findRun(
    db: MainDatabase,
    runId: number
): Promise<DagRunRecord | undefined> {
    const [row] = await db
        .select(runSelection)
        .from(schema.dagRuns)
        .innerJoin(schema.dags, eq(schema.dagRuns.dagId, schema.dags.id))
        .where(eq(schema.dagRuns.id, runId))
        .limit(1);

    return row === undefined ? undefined : toDagRunRecord(row);
}

export interface ListRunsOptions {
    readonly dagKey?: string;
    readonly limit?: number;
    readonly offset?: number;
}

export async function listRuns(
    db: MainDatabase,
    options: ListRunsOptions = {}
): Promise<readonly DagRunRecord[]> {
    const { dagKey, limit = 50, offset = 0 } = options;

    const rows = await db
        .select(runSelection)
        .from(schema.dagRuns)
        .innerJoin(schema.dags, eq(schema.dagRuns.dagId, schema.dags.id))
        .where(dagKey === undefined ? undefined : eq(schema.dags.name, dagKey))
        .orderBy(desc(schema.dagRuns.id))
        .limit(limit)
        .offset(offset);

    return rows.map(toDagRunRecord);
}

/** The stored spec for a run's revision, or `undefined` when it is missing. */
export async function findRunSpec(
    db: MainDatabase,
    runId: number
): Promise<GraphSpec | undefined> {
    const run = await findRun(db, runId);

    if (run === undefined || run.revisionId === null) {
        return;
    }

    const [revision] = await db
        .select({ spec: schema.dagRevisions.spec })
        .from(schema.dagRevisions)
        .where(eq(schema.dagRevisions.id, run.revisionId))
        .limit(1);

    return revision?.spec;
}

/** Mirror the orchestrator's terminal run status into the main database. */
export async function finishRunRecord(
    db: MainDatabase,
    runId: number,
    status: TerminalDagRunStatus,
    error: string | null,
    output: Readonly<Record<string, unknown>> | null = null
): Promise<void> {
    // SAFETY: run output is a plain JSON object of node values, so it matches
    // the catalog column's `Record<string, unknown>` type.
    const stored = output as Record<string, unknown> | null;

    await db
        .update(schema.dagRuns)
        .set({
            error,
            finishedAt: new Date(),
            output: stored,
            status,
            updatedAt: new Date(),
        })
        .where(eq(schema.dagRuns.id, runId));
}
