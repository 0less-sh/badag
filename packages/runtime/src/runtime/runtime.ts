/**
 * The durable workflow runtime.
 *
 * A workflow run owns one row in `workflow_runs`, a snapshot of the graph in
 * `workflow_nodes` and `workflow_edges`, and an append-only event log. This
 * module advances that state; it never owns a timer. The Durable Object calls
 * `advanceWorkflow` from its alarm and schedules the next alarm from the
 * returned wake-up time.
 *
 * Routing follows ADR 0012: a router selects labels, an edge is active when it
 * is unlabeled or its label is active, and each node's trigger rule decides
 * over its route-active incoming edges. A node with no active incoming edge is
 * skipped.
 */

import { checkSpec, orderSpec } from "@badag/core";
import type { BuiltDAG, GraphSpec } from "@badag/sdk";
import { eq, gt } from "drizzle-orm";

import type { TerminalRunStatus } from "../db/orchestrator/constants.ts";
import {
    constants as workflowConstants,
    schema,
} from "../db/orchestrator/index.ts";
import { executeNode, executeWaiter } from "./nodes.ts";
import { decide, isTerminalNode, isTerminalRun } from "./policy.ts";
import { addEvent, failNode, patchNode, skipNode } from "./state.ts";
import type {
    AdvanceResult,
    InEdge,
    Prepared,
    RunOutput,
    RunState,
    WorkflowDatabase,
    WorkflowEventType,
    WorkflowHooks,
    WorkflowSnapshot,
} from "./types.ts";
import { retriesOf } from "./values.ts";

// SQLite caps bound variables at 100 per statement. A workflow node row binds
// eleven columns (seven explicit plus four defaults), so eight rows stay under
// the limit with headroom.
const WORKFLOW_INSERT_BATCH_ROWS = 8;

const prepareGraph = (spec: GraphSpec): Prepared => {
    const incoming = new Map<string, InEdge[]>();
    const outLabels = new Map<string, Set<string>>();

    for (const edge of spec.edges) {
        const label = edge.label ?? "";
        const edges = incoming.get(edge.to) ?? [];

        edges.push({ from: edge.from, label });
        incoming.set(edge.to, edges);

        if (edge.label !== undefined) {
            const labels = outLabels.get(edge.from) ?? new Set<string>();

            labels.add(edge.label);
            outLabels.set(edge.from, labels);
        }
    }

    return { incoming, order: orderSpec(spec), outLabels };
};

const finishRun = async (
    state: RunState,
    status: TerminalRunStatus,
    error: string | null,
    output: RunOutput | null = null
): Promise<void> => {
    const finishedAt = new Date(state.hooks.now());

    await state.db
        .update(schema.workflowRuns)
        .set({
            error,
            finishedAt,
            output,
            status,
            updatedAt: finishedAt,
        })
        .where(eq(schema.workflowRuns.id, state.run.id));

    Object.assign(state.run, { error, finishedAt, output, status });

    let eventType: WorkflowEventType =
        workflowConstants.ENUM_EVENT_TYPE.RunCancelled;

    if (status === workflowConstants.ENUM_RUN_STATUS.Succeeded) {
        eventType = workflowConstants.ENUM_EVENT_TYPE.RunSucceeded;
    } else if (status === workflowConstants.ENUM_RUN_STATUS.Failed) {
        eventType = workflowConstants.ENUM_EVENT_TYPE.RunFailed;
    }

    await addEvent(state, eventType, undefined, { error });
    await state.hooks.finishRun(state.run.id, status, error, output);
};

const settle = async (state: RunState): Promise<AdvanceResult> => {
    const nodes = [...state.nodes.values()];

    if (nodes.length === 0) {
        const message = "Workflow has no nodes";

        await finishRun(
            state,
            workflowConstants.ENUM_RUN_STATUS.Failed,
            message
        );

        return {
            nextWakeAt: null,
            status: workflowConstants.ENUM_RUN_STATUS.Failed,
        };
    }

    if (nodes.every((node) => isTerminalNode(node.status))) {
        const failed = nodes.find(
            (node) => node.status === workflowConstants.ENUM_NODE_STATUS.Failed
        );

        const cancelled = nodes.some(
            (node) =>
                node.status === workflowConstants.ENUM_NODE_STATUS.Cancelled
        );

        let status: TerminalRunStatus =
            workflowConstants.ENUM_RUN_STATUS.Succeeded;

        if (failed !== undefined) {
            status = workflowConstants.ENUM_RUN_STATUS.Failed;
        } else if (cancelled) {
            status = workflowConstants.ENUM_RUN_STATUS.Cancelled;
        }

        const error = failed?.error ?? null;

        const output: RunOutput | null =
            status === workflowConstants.ENUM_RUN_STATUS.Succeeded
                ? Object.fromEntries(
                      nodes.map((node) => [node.key, node.output] as const)
                  )
                : null;

        await finishRun(state, status, error, output);

        return { nextWakeAt: null, status };
    }

    let nextWakeAt: number | null = null;

    for (const node of nodes) {
        if (isTerminalNode(node.status) || node.wakeAt === null) {
            continue;
        }

        const wakeAt = node.wakeAt.getTime();

        if (nextWakeAt === null || wakeAt < nextWakeAt) {
            nextWakeAt = wakeAt;
        }
    }

    if (nextWakeAt === null) {
        const message = "Workflow stalled with no runnable or waiting nodes";

        for (const node of nodes) {
            if (!isTerminalNode(node.status)) {
                // oxlint-disable-next-line eslint/no-await-in-loop -- ordered status writes.
                await failNode(state, node, message);
            }
        }

        await finishRun(
            state,
            workflowConstants.ENUM_RUN_STATUS.Failed,
            message
        );

        return {
            nextWakeAt: null,
            status: workflowConstants.ENUM_RUN_STATUS.Failed,
        };
    }

    return { nextWakeAt, status: workflowConstants.ENUM_RUN_STATUS.Running };
};

const loadState = async (
    db: WorkflowDatabase,
    implementations: BuiltDAG["implementations"],
    hooks: WorkflowHooks
): Promise<RunState | undefined> => {
    const [run] = await db.select().from(schema.workflowRuns).limit(1);

    if (run === undefined) {
        return;
    }

    const nodeRows = await db
        .select()
        .from(schema.workflowNodes)
        .orderBy(schema.workflowNodes.position);

    const edgeRows = await db.select().from(schema.workflowEdges);

    const nodes = new Map(nodeRows.map((node) => [node.key, node] as const));

    const spec: GraphSpec = {
        edges: edgeRows.map((edge) =>
            edge.label === ""
                ? { from: edge.fromKey, to: edge.toKey }
                : { from: edge.fromKey, label: edge.label, to: edge.toKey }
        ),
        key: run.dagKey,
        nodes: nodeRows.map((node) => ({
            config: node.config,
            key: node.key,
            type: node.type,
        })),
        revision: run.revision,
        specVersion: 1,
    };

    const activeLabels = new Set<string>();

    for (const node of nodeRows) {
        for (const label of node.routes) {
            activeLabels.add(label);
        }
    }

    return {
        activeLabels,
        db,
        hooks,
        implementations,
        nodes,
        prepared: prepareGraph(spec),
        run,
    };
};

/**
 * Read the run, its node states, and its event log.
 *
 * `after` limits the event log to rows with a larger id, so a polling or
 * reconnecting subscriber reads only events it has not seen.
 */
export async function getSnapshot(
    db: WorkflowDatabase,
    after?: number
): Promise<WorkflowSnapshot | null> {
    const [run] = await db.select().from(schema.workflowRuns).limit(1);

    if (run === undefined) {
        return null;
    }

    const nodes = await db
        .select()
        .from(schema.workflowNodes)
        .orderBy(schema.workflowNodes.position);

    const events = await db
        .select()
        .from(schema.workflowEvents)
        .where(
            after === undefined
                ? undefined
                : gt(schema.workflowEvents.id, after)
        )
        .orderBy(schema.workflowEvents.id);

    return { events, nodes, run };
}

/** Create the run snapshot for a main-database run id. */
export async function startWorkflow(options: {
    readonly db: WorkflowDatabase;
    readonly runId: number;
    readonly dagKey: string;
    readonly revision: string;
    readonly input: Record<string, unknown> | null;
    readonly spec: GraphSpec;
    readonly hooks: WorkflowHooks;
}): Promise<WorkflowSnapshot> {
    const [existing] = await options.db
        .select()
        .from(schema.workflowRuns)
        .limit(1);

    if (existing !== undefined) {
        const snapshot = await getSnapshot(options.db);

        if (snapshot === null) {
            throw new Error("The workflow run row exists without its snapshot");
        }

        return snapshot;
    }

    if (
        options.spec.key !== options.dagKey ||
        options.spec.revision !== options.revision
    ) {
        throw new Error(
            `Spec "${options.spec.key}@${options.spec.revision}" does not match run "${options.dagKey}@${options.revision}"`
        );
    }

    const findings = checkSpec(options.spec);

    if (findings.length > 0) {
        throw new Error(
            `Graph "${options.spec.key}" is invalid: ${findings[0]?.message ?? "unknown finding"}`
        );
    }

    const startedAt = new Date(options.hooks.now());

    // Materialization is a single transaction: a crash between the run, node,
    // edge, and event inserts must never leave a partial snapshot to settle.
    const startedEvent = options.db.transaction((tx) => {
        tx.insert(schema.workflowRuns)
            .values({
                dagKey: options.dagKey,
                id: options.runId,
                input: options.input ?? undefined,
                revision: options.revision,
                startedAt,
            })
            .run();

        const nodeRows = options.spec.nodes.map((node, position) => ({
            config: node.config,
            position,
            retries: retriesOf(node.config),
            role:
                node.config.role === undefined
                    ? workflowConstants.ENUM_NODE_ROLE.Compute
                    : String(node.config.role),
            triggerRule:
                node.config.triggerRule === undefined
                    ? workflowConstants.ENUM_TRIGGER_RULE.AllSuccess
                    : String(node.config.triggerRule),
            type: node.type,
            key: node.key,
        }));

        for (
            let offset = 0;
            offset < nodeRows.length;
            offset += WORKFLOW_INSERT_BATCH_ROWS
        ) {
            tx.insert(schema.workflowNodes)
                .values(
                    nodeRows.slice(offset, offset + WORKFLOW_INSERT_BATCH_ROWS)
                )
                .run();
        }

        const edgeRows = options.spec.edges.map((edge) => ({
            fromKey: edge.from,
            label: edge.label ?? "",
            toKey: edge.to,
        }));

        for (
            let offset = 0;
            offset < edgeRows.length;
            offset += WORKFLOW_INSERT_BATCH_ROWS
        ) {
            tx.insert(schema.workflowEdges)
                .values(
                    edgeRows.slice(offset, offset + WORKFLOW_INSERT_BATCH_ROWS)
                )
                .run();
        }

        return tx
            .insert(schema.workflowEvents)
            .values({
                createdAt: startedAt,
                type: workflowConstants.ENUM_EVENT_TYPE.RunStarted,
            })
            .returning()
            .get();
    });

    if (startedEvent !== undefined) {
        options.hooks.publish(startedEvent);
    }

    const snapshot = await getSnapshot(options.db);

    if (snapshot === null) {
        throw new Error("The workflow snapshot could not be read");
    }

    return snapshot;
}

/** Advance one run as far as its persisted state allows. */
export async function advanceWorkflow(
    db: WorkflowDatabase,
    implementations: BuiltDAG["implementations"],
    hooks: WorkflowHooks
): Promise<AdvanceResult> {
    const state = await loadState(db, implementations, hooks);

    if (state === undefined) {
        throw new Error("No workflow run exists in this orchestrator");
    }

    if (isTerminalRun(state.run.status)) {
        return { nextWakeAt: null, status: state.run.status };
    }

    let progressed = true;

    while (progressed) {
        progressed = false;

        for (const key of state.prepared.order) {
            const node = state.nodes.get(key);

            if (node === undefined || isTerminalNode(node.status)) {
                continue;
            }

            const decision = decide(state, node, hooks.now());

            if (decision.type === "pending") {
                continue;
            }

            progressed = true;

            if (decision.type === "skip") {
                // oxlint-disable-next-line eslint/no-await-in-loop
                await skipNode(state, node, decision.reason);
            } else if (decision.type === "fail") {
                // oxlint-disable-next-line eslint/no-await-in-loop
                await failNode(state, node, decision.error);
            } else if (decision.type === "run") {
                // oxlint-disable-next-line eslint/no-await-in-loop
                await executeNode(state, node);
            } else if (
                node.role === workflowConstants.ENUM_NODE_ROLE.Waiter ||
                node.type === "trigger"
            ) {
                // A node suspended on a waiter carries a wake-up time. Any
                // other running node lost its execution turn to an eviction.
                // oxlint-disable-next-line eslint/no-await-in-loop
                await executeWaiter(state, node);
            } else {
                // oxlint-disable-next-line eslint/no-await-in-loop
                await failNode(
                    state,
                    node,
                    "Node execution was interrupted before it completed"
                );
            }
        }
    }

    return await settle(state);
}

/** Cancel every unfinished node and mirror the run status. */
// oxlint-disable eslint/no-await-in-loop -- cancellation writes are ordered.
export async function cancelWorkflow(
    db: WorkflowDatabase,
    hooks: WorkflowHooks
): Promise<WorkflowSnapshot | null> {
    const state = await loadState(db, new Map(), hooks);

    if (state === undefined) {
        return null;
    }

    if (isTerminalRun(state.run.status)) {
        return await getSnapshot(db);
    }

    const finishedAt = new Date(hooks.now());

    for (const node of state.nodes.values()) {
        if (isTerminalNode(node.status)) {
            continue;
        }

        await patchNode(state, node.key, {
            finishedAt,
            reason: "run cancelled",
            status: workflowConstants.ENUM_NODE_STATUS.Cancelled,
            wakeAt: null,
        });
        await addEvent(
            state,
            workflowConstants.ENUM_EVENT_TYPE.NodeSkipped,
            node,
            { reason: "run cancelled" }
        );
    }

    await finishRun(state, workflowConstants.ENUM_RUN_STATUS.Cancelled, null);

    return await getSnapshot(db);
}
// oxlint-enable eslint/no-await-in-loop

/** Fail a run from outside the scheduler, e.g. a missing registry entry. */
// oxlint-disable eslint/no-await-in-loop -- failure writes are ordered.
export async function failWorkflow(
    db: WorkflowDatabase,
    hooks: WorkflowHooks,
    error: string
): Promise<void> {
    const state = await loadState(db, new Map(), hooks);

    if (state === undefined || isTerminalRun(state.run.status)) {
        return;
    }

    for (const node of state.nodes.values()) {
        if (!isTerminalNode(node.status)) {
            await failNode(state, node, error);
        }
    }

    await finishRun(state, workflowConstants.ENUM_RUN_STATUS.Failed, error);
}
// oxlint-enable eslint/no-await-in-loop
