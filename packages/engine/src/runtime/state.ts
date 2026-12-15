import { and, eq } from "drizzle-orm";

/** Persisted node transitions and the run event log. */
import {
    constants as workflowConstants,
    schema,
} from "../db/orchestrator/index.ts";
import type {
    RunState,
    WorkflowEventType,
    WorkflowNodeRow,
    WorkflowNodeStatus,
} from "./types.ts";
import { jsonValue } from "./values.ts";

export const patchNode = async (
    state: RunState,
    key: string,
    patch: Partial<typeof schema.workflowNodes.$inferInsert>
): Promise<void> => {
    const updatedAt = new Date(state.hooks.now());

    await state.db
        .update(schema.workflowNodes)
        .set({ ...patch, updatedAt })
        .where(eq(schema.workflowNodes.key, key));

    const node = state.nodes.get(key);

    if (node !== undefined) {
        Object.assign(node, patch, { updatedAt });
    }
};

/**
 * Persist one event, then publish it to live subscribers.
 *
 * The row is read back so the published frame carries the assigned id: a
 * client can resume from it with `runs.get`, and a replayed frame is
 * indistinguishable from a live one.
 */
export const addEvent = async (
    state: RunState,
    type: WorkflowEventType,
    node?: { readonly key: string; readonly attempt: number },
    data?: Record<string, unknown>
): Promise<void> => {
    const [row] = await state.db
        .insert(schema.workflowEvents)
        .values({
            attempt: node?.attempt,
            createdAt: new Date(state.hooks.now()),
            data,
            nodeKey: node?.key,
            type,
        })
        .returning();

    if (row !== undefined) {
        state.hooks.publish(row);
    }
};

export const recordAttempt = async (
    state: RunState,
    node: WorkflowNodeRow,
    status: WorkflowNodeStatus,
    patch?: {
        readonly output?: unknown;
        readonly error?: string | null;
        readonly startedAt?: Date | null;
        readonly finishedAt?: Date | null;
    }
): Promise<void> => {
    const now = new Date(state.hooks.now());

    await state.db
        .insert(schema.workflowAttempts)
        .values({
            attempt: node.attempt,
            createdAt: now,
            error: patch?.error ?? null,
            finishedAt: patch?.finishedAt ?? null,
            nodeKey: node.key,
            output: patch?.output,
            startedAt: patch?.startedAt ?? now,
            status,
        })
        .onConflictDoUpdate({
            target: [
                schema.workflowAttempts.nodeKey,
                schema.workflowAttempts.attempt,
            ],
            set: {
                error: patch?.error ?? null,
                finishedAt: patch?.finishedAt ?? null,
                output: patch?.output,
                startedAt: patch?.startedAt ?? now,
                status,
            },
        });
};

/**
 * Persist one event and publish it synchronously.
 *
 * `NodeContext.log` is synchronous, so a node's log line is written and
 * broadcast at the moment it is logged rather than at node settlement. The
 * durable-sqlite driver is a sync API underneath, so `.get()` returns the row
 * immediately.
 */
export const addEventSync = (
    state: RunState,
    type: WorkflowEventType,
    node?: { readonly key: string; readonly attempt: number },
    data?: Record<string, unknown>
): void => {
    const row = state.db
        .insert(schema.workflowEvents)
        .values({
            attempt: node?.attempt,
            createdAt: new Date(state.hooks.now()),
            data,
            nodeKey: node?.key,
            type,
        })
        .returning()
        .get();

    if (row !== undefined) {
        state.hooks.publish(row);
    }
};

export const failNode = async (
    state: RunState,
    node: WorkflowNodeRow,
    error: string
): Promise<void> => {
    await patchNode(state, node.key, {
        error,
        finishedAt: new Date(state.hooks.now()),
        reason: null,
        status: workflowConstants.ENUM_NODE_STATUS.Failed,
        wakeAt: null,
    });
    await addEvent(state, workflowConstants.ENUM_EVENT_TYPE.NodeFailed, node, {
        error,
    });
};

export const skipNode = async (
    state: RunState,
    node: WorkflowNodeRow,
    reason: string
): Promise<void> => {
    await patchNode(state, node.key, {
        error: null,
        finishedAt: new Date(state.hooks.now()),
        reason,
        status: workflowConstants.ENUM_NODE_STATUS.Skipped,
        wakeAt: null,
    });
    await addEvent(state, workflowConstants.ENUM_EVENT_TYPE.NodeSkipped, node, {
        reason,
    });
};

export const succeedNode = async (
    state: RunState,
    node: WorkflowNodeRow,
    // oxlint-disable-next-line anti-slop/no-unknown-parameters -- an implementation's value is unknown until stored.
    output: unknown
): Promise<void> => {
    const finishedAt = new Date(state.hooks.now());
    const stored = jsonValue(output);

    await patchNode(state, node.key, {
        error: null,
        finishedAt,
        output: stored,
        reason: null,
        status: workflowConstants.ENUM_NODE_STATUS.Succeeded,
        wakeAt: null,
    });
    await state.db
        .update(schema.workflowAttempts)
        .set({
            finishedAt,
            output: stored,
            status: workflowConstants.ENUM_NODE_STATUS.Succeeded,
        })
        .where(
            and(
                eq(schema.workflowAttempts.nodeKey, node.key),
                eq(schema.workflowAttempts.attempt, node.attempt)
            )
        );
    await addEvent(
        state,
        workflowConstants.ENUM_EVENT_TYPE.NodeSucceeded,
        node
    );
};

export const applySelection = async (
    state: RunState,
    node: WorkflowNodeRow,
    selection: readonly string[]
): Promise<void> => {
    const labels = state.prepared.outLabels.get(node.key) ?? new Set<string>();
    const routes: string[] = [];
    const targets: string[] = [];

    for (const selected of selection) {
        if (labels.has(selected)) {
            routes.push(selected);
        } else if (state.nodes.has(selected)) {
            targets.push(selected);
        } else {
            throw new Error(
                `Router "${node.key}" selected "${selected}", which is neither an outgoing label nor a node key`
            );
        }
    }

    const merged = [...new Set([...node.routes, ...routes])];

    await patchNode(state, node.key, { routes: merged });

    for (const target of targets) {
        // oxlint-disable-next-line eslint/no-await-in-loop -- writes are ordered.
        await patchNode(state, target, { targeted: true });
    }

    for (const route of routes) {
        state.activeLabels.add(route);
    }

    await addEvent(
        state,
        workflowConstants.ENUM_EVENT_TYPE.RouteSelected,
        node,
        { routes, targets }
    );
};
