import type { NodeContext } from "@badag/sdk";
import { and, eq } from "drizzle-orm";

/** Node execution: implementations, routers, and waiters. */
import {
    constants as workflowConstants,
    schema,
} from "../db/orchestrator/index.ts";
import { NODE_ROLES } from "./policy.ts";
import {
    addEvent,
    addEventSync,
    applySelection,
    failNode,
    patchNode,
    recordAttempt,
    succeedNode,
} from "./state.ts";
import type { RunState, WorkflowNodeRow } from "./types.ts";
import {
    booleanConfig,
    errorMessage,
    jsonValue,
    numberConfig,
    selectionOf,
    show,
} from "./values.ts";

const DEFAULT_SENSOR_INTERVAL_MS = 1000;
const TRIGGER_POLL_INTERVAL_MS = 1000;

type ExecutionRole =
    | typeof workflowConstants.ENUM_NODE_ROLE.Compute
    | typeof workflowConstants.ENUM_NODE_ROLE.Router;

/**
 * Build the context one implementation call receives.
 *
 * `log` writes and broadcasts the `node-log` event synchronously, so a
 * subscriber sees each line while the node is still running. The durable-sqlite
 * write is synchronous beneath the Drizzle call, so no await is needed and the
 * `NodeLog` signature stays synchronous.
 */
const nodeContext = (
    state: RunState,
    key: string,
    attempt: number
): NodeContext<string> => ({
    key,
    log: (message, data) => {
        addEventSync(
            state,
            workflowConstants.ENUM_EVENT_TYPE.NodeLog,
            { attempt, key },
            data === undefined ? { message } : { ...data, message }
        );
    },
});

// oxlint-disable eslint/no-await-in-loop -- retries are sequential by design.
const executeImplementation = async (
    state: RunState,
    node: WorkflowNodeRow,
    mode: ExecutionRole
): Promise<void> => {
    const implementation = state.implementations.get(node.key);

    if (implementation === undefined) {
        await failNode(state, node, `Node "${node.key}" has no implementation`);

        return;
    }

    const totalAttempts = node.retries >= 0 ? Math.max(1, node.retries + 1) : 1;

    for (
        let attempt = node.attempt + 1;
        attempt <= totalAttempts;
        attempt += 1
    ) {
        const startedAt = new Date(state.hooks.now());

        await patchNode(state, node.key, {
            attempt,
            error: null,
            startedAt: node.startedAt ?? startedAt,
            status: workflowConstants.ENUM_NODE_STATUS.Running,
            wakeAt: null,
        });

        const attemptNode = { ...node, attempt };

        await recordAttempt(
            state,
            attemptNode,
            workflowConstants.ENUM_NODE_STATUS.Running,
            { startedAt }
        );
        await addEvent(
            state,
            workflowConstants.ENUM_EVENT_TYPE.NodeStarted,
            attemptNode
        );

        try {
            // Retries are sequential: each one starts after the previous ends.
            // oxlint-disable-next-line eslint/no-await-in-loop
            const value = await implementation.run(
                nodeContext(state, node.key, attempt)
            );

            if (mode === workflowConstants.ENUM_NODE_ROLE.Router) {
                // oxlint-disable-next-line eslint/no-await-in-loop
                await applySelection(state, node, selectionOf(node.key, value));
            }

            // oxlint-disable-next-line eslint/no-await-in-loop
            await succeedNode(state, node, value);

            return;
        } catch (error) {
            const message = errorMessage(error);

            // oxlint-disable-next-line eslint/no-await-in-loop
            await state.db
                .update(schema.workflowAttempts)
                .set({
                    error: message,
                    finishedAt: new Date(state.hooks.now()),
                    status: workflowConstants.ENUM_NODE_STATUS.Failed,
                })
                .where(
                    and(
                        eq(schema.workflowAttempts.nodeKey, node.key),
                        eq(schema.workflowAttempts.attempt, attempt)
                    )
                );

            // The terminal attempt is reported by `failNode`; emitting it here
            // too would publish the same failure twice.
            if (attempt >= totalAttempts) {
                await failNode(state, { ...node, attempt }, message);

                return;
            }

            // oxlint-disable-next-line eslint/no-await-in-loop
            await addEvent(
                state,
                workflowConstants.ENUM_EVENT_TYPE.NodeFailed,
                attemptNode,
                { error: message }
            );

            await patchNode(state, node.key, { error: message });
        }
    }
};
// oxlint-enable eslint/no-await-in-loop

const waitDelay = async (
    state: RunState,
    node: WorkflowNodeRow
): Promise<void> => {
    const durationMs = numberConfig(node.config, "durationMs", 0);

    if (durationMs === undefined) {
        await failNode(
            state,
            node,
            `Delay "${node.key}" needs a non-negative durationMs`
        );

        return;
    }

    if (node.attempt > 0) {
        await succeedNode(state, node, { durationMs });

        return;
    }

    const now = state.hooks.now();
    const wakeAt = new Date(now + durationMs);

    await patchNode(state, node.key, {
        attempt: 1,
        startedAt: new Date(now),
        status: workflowConstants.ENUM_NODE_STATUS.Running,
        wakeAt,
    });

    const attemptNode = { ...node, attempt: 1 };

    await recordAttempt(
        state,
        attemptNode,
        workflowConstants.ENUM_NODE_STATUS.Running,
        { startedAt: new Date(now) }
    );
    await addEvent(
        state,
        workflowConstants.ENUM_EVENT_TYPE.NodeStarted,
        attemptNode
    );
    await addEvent(
        state,
        workflowConstants.ENUM_EVENT_TYPE.NodeWaiting,
        attemptNode,
        { durationMs, wakeAt: wakeAt.getTime() }
    );
};

const waitSensor = async (
    state: RunState,
    node: WorkflowNodeRow
): Promise<void> => {
    const implementation = state.implementations.get(node.key);

    if (implementation === undefined) {
        await failNode(
            state,
            node,
            `Sensor "${node.key}" has no predicate implementation`
        );

        return;
    }

    const intervalMs =
        numberConfig(node.config, "pollIntervalMs", 1) ??
        DEFAULT_SENSOR_INTERVAL_MS;

    if (node.attempt === 0) {
        const startedAt = new Date(state.hooks.now());

        await patchNode(state, node.key, {
            attempt: 1,
            startedAt,
            status: workflowConstants.ENUM_NODE_STATUS.Running,
        });
        await recordAttempt(
            state,
            { ...node, attempt: 1 },
            workflowConstants.ENUM_NODE_STATUS.Running,
            { startedAt }
        );
        await addEvent(state, workflowConstants.ENUM_EVENT_TYPE.NodeStarted, {
            ...node,
            attempt: 1,
        });
    }

    const active = { ...node, attempt: Math.max(1, node.attempt) };

    try {
        const observed = await implementation.run(
            nodeContext(state, node.key, active.attempt)
        );

        if (observed === true) {
            await succeedNode(state, active, observed);

            return;
        }

        if (observed !== false) {
            throw new TypeError(
                `Sensor "${node.key}" must return a boolean, received ${show(observed)}`
            );
        }

        const wakeAt = new Date(state.hooks.now() + intervalMs);

        await patchNode(state, node.key, {
            error: null,
            status: workflowConstants.ENUM_NODE_STATUS.Running,
            wakeAt,
        });
        await addEvent(
            state,
            workflowConstants.ENUM_EVENT_TYPE.NodeWaiting,
            active,
            { intervalMs, wakeAt: wakeAt.getTime() }
        );
    } catch (error) {
        const message = errorMessage(error);
        const failedAttempt = active.attempt;
        const exhausted = node.retries < 0 || failedAttempt >= node.retries + 1;

        await state.db
            .update(schema.workflowAttempts)
            .set({
                error: message,
                finishedAt: new Date(state.hooks.now()),
                status: workflowConstants.ENUM_NODE_STATUS.Failed,
            })
            .where(
                and(
                    eq(schema.workflowAttempts.nodeKey, node.key),
                    eq(schema.workflowAttempts.attempt, failedAttempt)
                )
            );

        if (exhausted) {
            // `failNode` reports the terminal failure; emitting it here too
            // would publish the same failure twice.
            await failNode(state, node, message);

            return;
        }

        await addEvent(
            state,
            workflowConstants.ENUM_EVENT_TYPE.NodeFailed,
            active,
            { error: message }
        );

        const nextAttempt = failedAttempt + 1;
        const wakeAt = new Date(state.hooks.now() + intervalMs);

        await patchNode(state, node.key, {
            attempt: nextAttempt,
            error: message,
            status: workflowConstants.ENUM_NODE_STATUS.Running,
            wakeAt,
        });
        await recordAttempt(
            state,
            { ...node, attempt: nextAttempt },
            workflowConstants.ENUM_NODE_STATUS.Running,
            { startedAt: new Date(state.hooks.now()) }
        );
        await addEvent(state, workflowConstants.ENUM_EVENT_TYPE.NodeStarted, {
            ...node,
            attempt: nextAttempt,
        });
    }
};

// oxlint-disable anti-slop/no-runtime-typeof -- persisted JSON output is open.
const childRunIdOf = (node: WorkflowNodeRow): number | undefined => {
    const { output } = node;

    if (
        typeof output !== "object" ||
        output === null ||
        !("childRunId" in output)
    ) {
        return;
    }

    const value = output.childRunId;

    return typeof value === "number" && Number.isInteger(value)
        ? value
        : undefined;
};
// oxlint-enable anti-slop/no-runtime-typeof

const waitTrigger = async (
    state: RunState,
    node: WorkflowNodeRow
): Promise<void> => {
    const { dagId } = node.config;

    // oxlint-disable-next-line anti-slop/no-runtime-typeof -- config is open JSON.
    if (typeof dagId !== "string" || dagId.length === 0) {
        await failNode(state, node, `Trigger "${node.key}" needs a dagId`);

        return;
    }

    const waitForCompletion = booleanConfig(node.config, "waitForCompletion");

    if (node.attempt === 0) {
        let childRunId: number;

        try {
            childRunId = await state.hooks.trigger(
                dagId,
                state.run.id,
                node.key
            );
        } catch (error) {
            await failNode(state, node, errorMessage(error));

            return;
        }

        const now = state.hooks.now();
        const startedAt = new Date(now);

        await patchNode(state, node.key, {
            attempt: 1,
            output: { childRunId },
            startedAt,
            status: workflowConstants.ENUM_NODE_STATUS.Running,
            wakeAt: new Date(now + TRIGGER_POLL_INTERVAL_MS),
        });
        await recordAttempt(
            state,
            { ...node, attempt: 1 },
            workflowConstants.ENUM_NODE_STATUS.Running,
            { startedAt }
        );
        await addEvent(state, workflowConstants.ENUM_EVENT_TYPE.NodeStarted, {
            ...node,
            attempt: 1,
        });
        await addEvent(
            state,
            workflowConstants.ENUM_EVENT_TYPE.NodeWaiting,
            { ...node, attempt: 1 },
            { childRunId, dagId, waitForCompletion }
        );

        if (!waitForCompletion) {
            await succeedNode(
                state,
                { ...node, attempt: 1, output: { childRunId } },
                { childRunId }
            );
        }

        return;
    }

    const childRunId = childRunIdOf(node);

    if (childRunId === undefined) {
        await failNode(
            state,
            node,
            `Trigger "${node.key}" has no child run to poll`
        );

        return;
    }

    const child = await state.hooks.childStatus(childRunId);

    if (
        child === null ||
        child.status === workflowConstants.ENUM_RUN_STATUS.Running
    ) {
        await patchNode(state, node.key, {
            status: workflowConstants.ENUM_NODE_STATUS.Running,
            wakeAt: new Date(state.hooks.now() + TRIGGER_POLL_INTERVAL_MS),
        });

        return;
    }

    if (child.status === workflowConstants.ENUM_RUN_STATUS.Succeeded) {
        await succeedNode(state, node, {
            childRunId,
            output: jsonValue(child.output),
        });

        return;
    }

    if (child.status === workflowConstants.ENUM_RUN_STATUS.Cancelled) {
        await patchNode(state, node.key, {
            finishedAt: new Date(state.hooks.now()),
            reason: `child run ${childRunId} was cancelled`,
            status: workflowConstants.ENUM_NODE_STATUS.Cancelled,
            wakeAt: null,
        });
        await addEvent(
            state,
            workflowConstants.ENUM_EVENT_TYPE.NodeSkipped,
            node,
            { childRunId, reason: "child run cancelled" }
        );

        return;
    }

    await failNode(
        state,
        node,
        child.error ?? `Child run ${childRunId} failed`
    );
};

export const executeWaiter = async (
    state: RunState,
    node: WorkflowNodeRow
): Promise<void> => {
    switch (node.type) {
        case "delay": {
            await waitDelay(state, node);

            return;
        }

        case "sensor": {
            await waitSensor(state, node);

            return;
        }

        case "trigger": {
            await waitTrigger(state, node);

            return;
        }

        default: {
            await executeImplementation(
                state,
                node,
                workflowConstants.ENUM_NODE_ROLE.Compute
            );
        }
    }
};

export const executeNode = async (
    state: RunState,
    node: WorkflowNodeRow
): Promise<void> => {
    // The dialect presets give `trigger` a compute role even though it may
    // suspend on the child run, so its type selects the trigger path.
    if (
        node.type === "delay" ||
        node.type === "sensor" ||
        node.type === "trigger"
    ) {
        await executeWaiter(state, node);

        return;
    }

    if (node.retries < 0) {
        await failNode(state, node, "retries must be a non-negative integer");

        return;
    }

    if (!NODE_ROLES.has(node.role)) {
        await failNode(
            state,
            node,
            `Unknown node role ${show(node.role)}; expected compute, router, or waiter`
        );

        return;
    }

    switch (node.role) {
        case workflowConstants.ENUM_NODE_ROLE.Compute: {
            await executeImplementation(
                state,
                node,
                workflowConstants.ENUM_NODE_ROLE.Compute
            );

            return;
        }

        case workflowConstants.ENUM_NODE_ROLE.Router: {
            await executeImplementation(
                state,
                node,
                workflowConstants.ENUM_NODE_ROLE.Router
            );

            return;
        }

        default: {
            await executeWaiter(state, node);
        }
    }
};
