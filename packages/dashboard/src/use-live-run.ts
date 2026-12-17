import type { WorkflowSnapshot } from "@badag/runtime/contract";
import type { StreamSnapshot } from "@badag/runtime/stream/protocol";
import { useQueryClient } from "@tanstack/react-query";
import type { QueryKey } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";

import { mergeStreamEvent } from "./run-state.ts";
import type { LiveRun } from "./run-state.ts";
import { fromWireEvent, fromWireSnapshot } from "./stream-wire.ts";
import { useRunStream } from "./use-run-stream.ts";
import type { RunStreamEvent } from "./use-run-stream.ts";

const REFRESH_DELAY_MS = 150;

const TERMINAL_NODE_EVENTS = new Set([
    "node-failed",
    "node-skipped",
    "node-succeeded",
]);

const TERMINAL_RUN_EVENTS = new Set([
    "run-cancelled",
    "run-failed",
    "run-succeeded",
]);

/**
 * Keep one run's live snapshot in sync with the runtime event stream.
 *
 * The TanStack Query result is the initial and authoritative snapshot; stream
 * snapshots replace it, and stream events fold into it incrementally. Terminal
 * events trigger one coalesced query invalidation so outputs and finish times
 * come from `runs.get`.
 */
export const useLiveRun = (
    runId: number,
    workflow: WorkflowSnapshot | null | undefined,
    queryKey: QueryKey,
    ready: boolean
) => {
    const queryClient = useQueryClient();
    const [live, setLive] = useState<LiveRun | null>(null);
    const refreshTimer = useRef<number | undefined>(undefined);

    useEffect(() => {
        if (workflow === null || workflow === undefined) {
            setLive(null);

            return;
        }

        setLive({
            events: workflow.events,
            nodes: workflow.nodes,
            run: workflow.run,
        });
    }, [workflow]);

    useEffect(
        () => () => {
            if (refreshTimer.current !== undefined) {
                window.clearTimeout(refreshTimer.current);
            }
        },
        []
    );

    const queueRefetch = useCallback(() => {
        if (refreshTimer.current !== undefined) {
            window.clearTimeout(refreshTimer.current);
        }

        refreshTimer.current = window.setTimeout(() => {
            refreshTimer.current = undefined;
            void queryClient.invalidateQueries({ queryKey });
        }, REFRESH_DELAY_MS);
    }, [queryClient, queryKey]);

    const handleSnapshot = useCallback((snapshot: StreamSnapshot) => {
        const next = fromWireSnapshot(snapshot);

        setLive((current) => ({
            events: current?.events ?? [],
            nodes: next.nodes,
            run: next.run,
        }));
    }, []);

    const handleEvent = useCallback(
        (event: RunStreamEvent) => {
            const converted = fromWireEvent(event);

            setLive((current) =>
                current === null
                    ? current
                    : mergeStreamEvent(current, converted)
            );

            if (
                TERMINAL_NODE_EVENTS.has(converted.type) ||
                TERMINAL_RUN_EVENTS.has(converted.type)
            ) {
                queueRefetch();
            }
        },
        [queueRefetch]
    );

    const status = live?.run.status ?? workflow?.run.status ?? "unknown";
    const streamEnabled = ready && status === "running";

    const connected = useRunStream(streamEnabled ? runId : null, {
        onEvent: handleEvent,
        onSnapshot: handleSnapshot,
    });

    return { connected, live, status };
};
