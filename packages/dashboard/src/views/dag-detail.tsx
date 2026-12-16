import type { DagDetail } from "@badag/runtime/contract";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";

import { DagGraph } from "../components/dag-graph.tsx";
import {
    BACK_LINK_CLASS,
    EmptyState,
    ErrorBanner,
    PageHeader,
    Panel,
    PanelHeader,
    PRIMARY_BUTTON_CLASS,
    StatGrid,
} from "../components/ui.tsx";
import { errorMessage, scheduleLabel } from "../format.ts";
import { orpc } from "../orpc.ts";
import { RUNS_LIST_INPUT } from "../queries.ts";

function DagDetailBody({
    busy,
    dag,
    isPending,
    onRun,
}: {
    readonly busy: boolean;
    readonly dag: DagDetail | undefined;
    readonly isPending: boolean;
    readonly onRun: () => void;
}) {
    if (isPending) {
        return (
            <Panel>
                <EmptyState>Loading DAG...</EmptyState>
            </Panel>
        );
    }

    if (dag === undefined) {
        return null;
    }

    return (
        <>
            <PageHeader
                action={
                    <button
                        className={PRIMARY_BUTTON_CLASS}
                        disabled={busy}
                        onClick={onRun}
                        type="button"
                    >
                        {busy ? "Starting..." : "Run"}
                    </button>
                }
                description={dag.description || "No description"}
                title={dag.key}
            />
            <div className="mt-5 grid gap-5">
                <StatGrid
                    items={[
                        {
                            label: "Revision",
                            value: (
                                <code className="font-mono text-[11px] text-slate-600 dark:text-slate-400">
                                    {dag.spec.revision}
                                </code>
                            ),
                        },
                        {
                            label: "Schedule",
                            value: scheduleLabel(dag.schedule),
                        },
                        {
                            label: "Nodes",
                            value: (
                                <span className="font-mono text-[12px] tabular-nums">
                                    {dag.spec.nodes.length}
                                </span>
                            ),
                        },
                        {
                            label: "Edges",
                            value: (
                                <span className="font-mono text-[12px] tabular-nums">
                                    {dag.spec.edges.length}
                                </span>
                            ),
                        },
                    ]}
                />
                <Panel>
                    <PanelHeader
                        meta={`${dag.spec.nodes.length} nodes · ${dag.spec.edges.length} edges`}
                        title="Workflow graph"
                    />
                    <DagGraph spec={dag.spec} />
                </Panel>
            </div>
        </>
    );
}

export function DagDetailView({ dagKey }: { readonly dagKey: string }) {
    const navigate = useNavigate();
    const queryClient = useQueryClient();

    const dagQuery = useQuery(
        orpc.dags.get.queryOptions({ input: { key: dagKey } })
    );

    const createRun = useMutation({
        ...orpc.runs.create.mutationOptions(),
        onSuccess: (view) => {
            void queryClient.invalidateQueries({
                queryKey: orpc.runs.list.queryKey({ input: RUNS_LIST_INPUT }),
            });
            void navigate({
                params: { id: String(view.run.id) },
                to: "/runs/$id",
            });
        },
    });

    const error = dagQuery.error ?? createRun.error;

    return (
        <section>
            <nav
                aria-label="Breadcrumb"
                className="mb-4 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400"
            >
                <Link className={BACK_LINK_CLASS} to="/">
                    DAGs
                </Link>
                <span
                    aria-hidden="true"
                    className="text-slate-300 dark:text-slate-600"
                >
                    /
                </span>
                <span className="text-slate-700 dark:text-slate-200">
                    {dagKey}
                </span>
            </nav>
            <ErrorBanner
                message={error === null ? null : errorMessage(error)}
            />
            <DagDetailBody
                busy={createRun.isPending}
                dag={dagQuery.data}
                isPending={dagQuery.isPending}
                onRun={() => {
                    createRun.mutate({ key: dagKey });
                }}
            />
        </section>
    );
}
