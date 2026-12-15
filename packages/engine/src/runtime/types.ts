/** Shared row, hook, and scheduler types for the workflow runtime. */
import type { BuiltDAG } from "@badag/sdk";
import type { DrizzleSqliteDODatabase } from "drizzle-orm/durable-sqlite";

import type { TerminalRunStatus } from "../db/orchestrator/constants.ts";
import type {
    schema,
    constants as workflowConstants,
} from "../db/orchestrator/index.ts";

export type WorkflowDatabase = DrizzleSqliteDODatabase<typeof schema>;

export type WorkflowRunRow = typeof schema.workflowRuns.$inferSelect;

export type WorkflowNodeRow = typeof schema.workflowNodes.$inferSelect;

export type WorkflowEventRow = typeof schema.workflowEvents.$inferSelect;

export type WorkflowRunStatus = WorkflowRunRow["status"];

export type WorkflowNodeStatus = WorkflowNodeRow["status"];

export type WorkflowEventType =
    (typeof workflowConstants.LIST_EVENT_TYPE)[number];

export interface ChildRunSnapshot {
    readonly runId: number;
    readonly status: WorkflowRunStatus;
    readonly output: unknown;
    readonly error: string | null;
}

/** Effects the Durable Object owns: clocks, child runs, and the main mirror. */
export interface WorkflowHooks {
    readonly now: () => number;
    /**
     * Publishes one persisted event to the run's live subscribers.
     *
     * Called after the row is written, so a client that receives it can always
     * read the same event back. Never awaited: streaming must not delay or fail
     * a run.
     */
    readonly publish: (event: WorkflowEventRow) => void;
    readonly trigger: (
        dagKey: string,
        parentRunId: number,
        parentTaskKey: string
    ) => Promise<number>;
    readonly childStatus: (runId: number) => Promise<ChildRunSnapshot | null>;
    readonly finishRun: (
        runId: number,
        status: TerminalRunStatus,
        error: string | null,
        output: RunOutput | null
    ) => Promise<void>;
}

/** A finished run's output: one value per node, keyed by node key. */
export type RunOutput = Readonly<Record<string, unknown>>;

export interface WorkflowSnapshot {
    readonly run: WorkflowRunRow;
    readonly nodes: readonly WorkflowNodeRow[];
    readonly events: readonly WorkflowEventRow[];
}

export interface AdvanceResult {
    readonly status: WorkflowRunStatus;
    readonly nextWakeAt: number | null;
}

export interface InEdge {
    readonly from: string;
    readonly label: string;
}

export interface Prepared {
    readonly incoming: ReadonlyMap<string, readonly InEdge[]>;
    readonly outLabels: ReadonlyMap<string, ReadonlySet<string>>;
    readonly order: readonly string[];
}

export interface RunState {
    readonly db: WorkflowDatabase;
    readonly hooks: WorkflowHooks;
    readonly implementations: BuiltDAG["implementations"];
    readonly run: WorkflowRunRow;
    readonly nodes: Map<string, WorkflowNodeRow>;
    readonly prepared: Prepared;
    readonly activeLabels: Set<string>;
    /**
     * Log lines written by the node currently executing.
     *
     * `NodeContext.log` is synchronous, so it appends here; the executor flushes
     * the queue into `workflow_events` around the node's terminal event.
     */
    readonly pendingLogs: PendingLog[];
}

export interface PendingLog {
    readonly attempt: number;
    readonly data?: Record<string, unknown>;
    readonly message: string;
    readonly nodeKey: string;
}

export type Decision =
    | { readonly type: "pending" }
    | { readonly type: "run" }
    | { readonly type: "resume" }
    | { readonly type: "skip"; readonly reason: string }
    | { readonly type: "fail"; readonly error: string };
