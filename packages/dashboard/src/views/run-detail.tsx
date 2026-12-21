import type {
    DagRunRecord,
    RunView,
    WorkflowEvent,
    WorkflowNode,
    WorkflowRun,
} from "@badag/runtime/contract";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@ui-sdk/react/button";
import { useMemo } from "react";

import { RunEventsPanel } from "../components/run-events-panel.tsx";
import { RunHeader } from "../components/run-header.tsx";
import { RunNodesPanel } from "../components/run-nodes-panel.tsx";
import {
    Breadcrumbs,
    EmptyState,
    ErrorBanner,
    Panel,
    StatGrid,
} from "../components/ui.tsx";
import { useLiveRun } from "../hooks/use-live-run.ts";
import { RUN_STATUS_RUNNING, RUNS_LIST_INPUT } from "../lib/constants.ts";
import { errorMessage, formatDuration, formatTime } from "../lib/format.ts";
import { orpc } from "../lib/orpc.ts";
import type { LiveRun } from "../lib/run-state.ts";

interface RunDetailData {
    readonly connected: boolean;
    readonly dagKey: string;
    readonly description: string | null;
    readonly errorText: string | null;
    readonly events: readonly WorkflowEvent[];
    readonly finishedAt: Date | null;
    readonly hasData: boolean;
    readonly isLoading: boolean;
    readonly nodes: readonly WorkflowNode[];
    readonly onCancel: () => Promise<void>;
    readonly onRetry: () => Promise<void>;
    readonly runError: string | null;
    readonly runId: number;
    readonly startedAt: Date | null;
    readonly status: string;
    readonly streamEnabled: boolean;
}

function RunDetailContent({
    connected,
    dagKey,
    description,
    errorText,
    events,
    finishedAt,
    hasData,
    isLoading,
    nodes,
    onCancel,
    onRetry,
    runId,
    startedAt,
    status,
    streamEnabled,
}: RunDetailData) {
    if (isLoading) {
        return (
            <Panel>
                <EmptyState>Loading run...</EmptyState>
            </Panel>
        );
    }

    if (!hasData) {
        if (errorText === null) {
            return null;
        }

        return <Button onClick={onRetry}>Retry</Button>;
    }

    const statItems = [
        {
            label: "Started",
            value: (
                <span className="text-[12px] whitespace-nowrap tabular-nums">
                    {formatTime(startedAt)}
                </span>
            ),
        },
        {
            label: "Finished",
            value: (
                <span className="text-[12px] whitespace-nowrap tabular-nums">
                    {formatTime(finishedAt)}
                </span>
            ),
        },
        {
            label: "Duration",
            value: (
                <span className="font-mono text-[12px] tabular-nums">
                    {formatDuration(startedAt, finishedAt)}
                </span>
            ),
        },
        {
            label: "Nodes",
            value: (
                <span className="font-mono text-[12px] tabular-nums">
                    {nodes.length}
                </span>
            ),
        },
    ];

    return (
        <div className="mt-5 grid gap-5">
            <RunHeader
                connected={connected}
                dagKey={dagKey}
                description={description}
                onCancel={onCancel}
                runId={runId}
                status={status}
                streamEnabled={streamEnabled}
            />
            <StatGrid items={statItems} />
            <RunNodesPanel nodes={nodes} />
            <RunEventsPanel events={events} />
        </div>
    );
}

interface RunSource {
    readonly catalogRun: DagRunRecord | null;
    readonly run: WorkflowRun | null;
}

const selectRunSource = (
    data: RunView | undefined,
    live: LiveRun | null
): RunSource => {
    const run = live?.run ?? data?.workflow?.run ?? null;
    const catalogRun = data?.run ?? null;

    return { catalogRun, run };
};

const selectRunCollections = (
    data: RunView | undefined,
    live: LiveRun | null
) => ({
    events: live?.events ?? data?.workflow?.events ?? [],
    nodes: live?.nodes ?? data?.workflow?.nodes ?? [],
});

const selectRunTiming = (
    run: WorkflowRun | null,
    catalogRun: DagRunRecord | null
) => ({
    finishedAt: run?.finishedAt ?? catalogRun?.finishedAt ?? null,
    startedAt: run?.startedAt ?? catalogRun?.startedAt ?? null,
});

const selectRunMeta = (
    run: WorkflowRun | null,
    catalogRun: DagRunRecord | null
) => ({
    dagKey: catalogRun?.dagKey ?? run?.dagKey ?? "",
    description: catalogRun?.description ?? null,
    runError: run?.error ?? catalogRun?.error ?? null,
});

const selectRunFields = (
    data: RunView | undefined,
    live: LiveRun | null,
    status: string
) => {
    const { catalogRun, run } = selectRunSource(data, live);

    return {
        ...selectRunMeta(run, catalogRun),
        ...selectRunTiming(run, catalogRun),
        ...selectRunCollections(data, live),
        streamEnabled: status === RUN_STATUS_RUNNING && data !== undefined,
    };
};

const useRunDetail = (runId: number) => {
    const queryClient = useQueryClient();

    const queryKey = useMemo(
        () => orpc.runs.get.queryKey({ input: { id: runId } }),
        [runId]
    );

    const runQuery = useQuery(
        orpc.runs.get.queryOptions({ input: { id: runId } })
    );

    const cancelRun = useMutation({
        ...orpc.runs.cancel.mutationOptions(),
        onSuccess: (view) => {
            queryClient.setQueryData(queryKey, view);
            void queryClient.invalidateQueries({
                queryKey: orpc.runs.list.queryKey({ input: RUNS_LIST_INPUT }),
            });
        },
    });

    const workflow = runQuery.data?.workflow ?? null;

    const { connected, live, status } = useLiveRun(
        runId,
        workflow,
        queryKey,
        !runQuery.isPending
    );

    const fields = selectRunFields(runQuery.data, live, status);
    const error = runQuery.error ?? cancelRun.error;
    const errorText = error === null ? null : errorMessage(error);

    return {
        ...fields,
        connected,
        errorText,
        hasData: runQuery.data !== undefined,
        isLoading: runQuery.isPending,
        onCancel: async () => {
            await cancelRun.mutateAsync({ id: runId });
        },
        onRetry: async () => {
            await runQuery.refetch();
        },
        runId,
        status,
    };
};

export function RunDetailView({ runId }: { readonly runId: number }) {
    const detail = useRunDetail(runId);

    return (
        <section>
            <Breadcrumbs
                current={`Run #${runId}`}
                parentLabel="Runs"
                parentTo="/runs"
            />
            <ErrorBanner message={detail.errorText} />
            <ErrorBanner message={detail.runError} />
            <RunDetailContent {...detail} />
        </section>
    );
}
