import type {
    DagRunRecord,
    RunView,
    WorkflowEvent,
    WorkflowNode,
    WorkflowRun,
} from "@badag/runtime/contract";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";

import { NodesTable } from "../components/nodes-table.tsx";
import { StatusBadge } from "../components/status-badge.tsx";
import {
    BACK_LINK_CLASS,
    DANGER_BUTTON_CLASS,
    EmptyState,
    ErrorBanner,
    PageHeader,
    Panel,
    PanelHeader,
    SECONDARY_BUTTON_CLASS,
    StatGrid,
    TABLE_BODY_CLASS,
    TABLE_CLASS,
    TABLE_ROW_CLASS,
    TABLE_TD_CLASS,
    TABLE_TH_CLASS,
    TABLE_WRAPPER_CLASS,
} from "../components/ui.tsx";
import {
    errorMessage,
    eventText,
    formatDuration,
    formatTime,
} from "../format.ts";
import { orpc } from "../orpc.ts";
import { RUNS_LIST_INPUT } from "../queries.ts";
import type { LiveRun } from "../run-state.ts";
import { useLiveRun } from "../use-live-run.ts";

function LivePill({ connected }: { readonly connected: boolean }) {
    const tone = connected
        ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
        : "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300";

    const dot = connected
        ? "bg-emerald-500 dark:bg-emerald-400"
        : "bg-slate-400 dark:bg-slate-500";

    return (
        <span
            className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] leading-4 font-medium ${tone}`}
        >
            <span
                aria-hidden="true"
                className={`size-1.5 rounded-full ${dot}${connected ? " animate-pulse" : ""}`}
            />
            {connected ? "Live" : "Reconnecting..."}
        </span>
    );
}

function RunHeader({
    cancelPending,
    connected,
    dagKey,
    description,
    onCancel,
    runId,
    status,
    streamEnabled,
}: {
    readonly cancelPending: boolean;
    readonly connected: boolean;
    readonly dagKey: string;
    readonly description: string | null;
    readonly onCancel: () => void;
    readonly runId: number;
    readonly status: string;
    readonly streamEnabled: boolean;
}) {
    return (
        <div>
            <PageHeader
                action={
                    status === "running" ? (
                        <button
                            className={DANGER_BUTTON_CLASS}
                            disabled={cancelPending}
                            onClick={onCancel}
                            type="button"
                        >
                            {cancelPending ? "Cancelling..." : "Cancel run"}
                        </button>
                    ) : undefined
                }
                description={description ?? undefined}
                title={
                    <span className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                        <span>Run #{runId}</span>
                        {dagKey === "" ? null : (
                            <Link
                                className="font-mono text-[15px] font-medium text-blue-700 underline-offset-4 transition-colors hover:text-blue-900 hover:underline dark:text-blue-400 dark:hover:text-blue-300"
                                params={{ key: dagKey }}
                                to="/dags/$key"
                            >
                                {dagKey}
                            </Link>
                        )}
                    </span>
                }
            />
            <div className="mt-3 flex flex-wrap items-center gap-2">
                <StatusBadge status={status} />
                {streamEnabled ? <LivePill connected={connected} /> : null}
            </div>
        </div>
    );
}

function RunNodesPanel({ nodes }: { readonly nodes: readonly WorkflowNode[] }) {
    return (
        <Panel>
            <PanelHeader
                meta={`${nodes.length} ${nodes.length === 1 ? "node" : "nodes"}`}
                title="Nodes"
            />
            {nodes.length === 0 ? (
                <EmptyState>No node state recorded yet.</EmptyState>
            ) : (
                <NodesTable nodes={nodes} />
            )}
        </Panel>
    );
}

type EventOrder = "latest" | "oldest";

const EVENT_ORDER_OPTIONS = [
    { label: "Latest first", value: "latest" },
    { label: "Oldest first", value: "oldest" },
] as const satisfies readonly {
    readonly label: string;
    readonly value: EventOrder;
}[];

function RunEventsPanel({
    events,
}: {
    readonly events: readonly WorkflowEvent[];
}) {
    const [order, setOrder] = useState<EventOrder>("latest");

    const orderedEvents = useMemo(
        () =>
            events.toSorted((left, right) =>
                order === "latest" ? right.id - left.id : left.id - right.id
            ),
        [events, order]
    );

    return (
        <Panel>
            <PanelHeader
                action={
                    <div
                        aria-label="Event log order"
                        className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-950/40"
                        role="group"
                    >
                        {EVENT_ORDER_OPTIONS.map((option) => {
                            const active = order === option.value;

                            return (
                                <button
                                    aria-pressed={active}
                                    className={`rounded-sm px-2 py-1 text-[11px] font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-600 ${
                                        active
                                            ? "bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)] dark:bg-slate-800 dark:text-slate-100"
                                            : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                                    }`}
                                    key={option.value}
                                    onClick={() => {
                                        setOrder(option.value);
                                    }}
                                    type="button"
                                >
                                    {option.label}
                                </button>
                            );
                        })}
                    </div>
                }
                meta={`${events.length} ${events.length === 1 ? "event" : "events"}`}
                title="Event log"
            />
            {events.length === 0 ? (
                <EmptyState>No events recorded yet.</EmptyState>
            ) : (
                <div className={TABLE_WRAPPER_CLASS}>
                    <table className={`${TABLE_CLASS} min-w-[760px]`}>
                        <thead>
                            <tr>
                                <th className={`${TABLE_TH_CLASS} w-[180px]`}>
                                    Time
                                </th>
                                <th className={`${TABLE_TH_CLASS} w-[170px]`}>
                                    Event
                                </th>
                                <th className={`${TABLE_TH_CLASS} w-[150px]`}>
                                    Node
                                </th>
                                <th className={TABLE_TH_CLASS}>Detail</th>
                            </tr>
                        </thead>
                        <tbody className={TABLE_BODY_CLASS}>
                            {orderedEvents.map((event) => (
                                <tr className={TABLE_ROW_CLASS} key={event.id}>
                                    <td
                                        className={`${TABLE_TD_CLASS} font-mono text-[11px] whitespace-nowrap text-slate-500 tabular-nums dark:text-slate-400`}
                                    >
                                        {formatTime(event.createdAt)}
                                    </td>
                                    <td className={TABLE_TD_CLASS}>
                                        <code className="font-mono text-[11px] text-slate-700 dark:text-slate-300">
                                            {event.type}
                                        </code>
                                    </td>
                                    <td
                                        className={`${TABLE_TD_CLASS} font-mono text-[11px] text-slate-500 dark:text-slate-400`}
                                    >
                                        {event.nodeKey ?? "run"}
                                    </td>
                                    <td
                                        className={`${TABLE_TD_CLASS} text-[12px] break-words text-slate-600 dark:text-slate-400`}
                                    >
                                        {eventText(event)}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </Panel>
    );
}

interface RunDetailData {
    readonly cancelPending: boolean;
    readonly connected: boolean;
    readonly dagKey: string;
    readonly description: string | null;
    readonly errorText: string | null;
    readonly events: readonly WorkflowEvent[];
    readonly finishedAt: Date | null;
    readonly hasData: boolean;
    readonly isLoading: boolean;
    readonly nodes: readonly WorkflowNode[];
    readonly onCancel: () => void;
    readonly onRetry: () => void;
    readonly runError: string | null;
    readonly runId: number;
    readonly startedAt: Date | null;
    readonly status: string;
    readonly streamEnabled: boolean;
}

function RunDetailContent({
    cancelPending,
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

        return (
            <button
                className={SECONDARY_BUTTON_CLASS}
                onClick={onRetry}
                type="button"
            >
                Retry
            </button>
        );
    }

    return (
        <div className="mt-5 grid gap-5">
            <RunHeader
                cancelPending={cancelPending}
                connected={connected}
                dagKey={dagKey}
                description={description}
                onCancel={onCancel}
                runId={runId}
                status={status}
                streamEnabled={streamEnabled}
            />
            <StatGrid
                items={[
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
                ]}
            />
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
        streamEnabled: status === "running" && data !== undefined,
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
        cancelPending: cancelRun.isPending,
        connected,
        errorText,
        hasData: runQuery.data !== undefined,
        isLoading: runQuery.isPending,
        onCancel: () => {
            cancelRun.mutate({ id: runId });
        },
        onRetry: () => {
            void runQuery.refetch();
        },
        runId,
        status,
    };
};

export function RunDetailView({ runId }: { readonly runId: number }) {
    const detail = useRunDetail(runId);

    return (
        <section>
            <nav
                aria-label="Breadcrumb"
                className="mb-4 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400"
            >
                <Link className={BACK_LINK_CLASS} to="/runs">
                    Runs
                </Link>
                <span
                    aria-hidden="true"
                    className="text-slate-300 dark:text-slate-600"
                >
                    /
                </span>
                <span className="text-slate-700 dark:text-slate-200">
                    Run #{runId}
                </span>
            </nav>
            <ErrorBanner message={detail.errorText} />
            <ErrorBanner message={detail.runError} />
            <RunDetailContent {...detail} />
        </section>
    );
}
