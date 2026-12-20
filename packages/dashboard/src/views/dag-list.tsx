import type { DagSummary } from "@badag/runtime/contract";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { Button } from "@ui-sdk/react/button";

import {
    EmptyState,
    ErrorBanner,
    PageHeader,
    Panel,
    PanelHeader,
    TABLE_BODY_CLASS,
    TABLE_CLASS,
    TABLE_ROW_CLASS,
    TABLE_TD_CLASS,
    TABLE_TH_CLASS,
    TABLE_WRAPPER_CLASS,
} from "../components/ui.tsx";
import { errorMessage, scheduleLabel } from "../format.ts";
import { orpc } from "../orpc.ts";
import { RUNS_LIST_INPUT } from "../queries.ts";

function DagCatalog({
    dags,
    onRun,
}: {
    readonly dags: readonly DagSummary[];
    readonly onRun: (key: string) => Promise<void>;
}) {
    return (
        <Panel>
            <PanelHeader
                meta={`${dags.length} ${dags.length === 1 ? "DAG" : "DAGs"}`}
                title="Registered DAGs"
            />
            <div className={TABLE_WRAPPER_CLASS}>
                <table className={`${TABLE_CLASS} min-w-[760px]`}>
                    <thead>
                        <tr>
                            <th className={`${TABLE_TH_CLASS} w-[42%]`}>DAG</th>
                            <th className={TABLE_TH_CLASS}>Revision</th>
                            <th className={TABLE_TH_CLASS}>Schedule</th>
                            <th className={`${TABLE_TH_CLASS} text-right`}>
                                Actions
                            </th>
                        </tr>
                    </thead>
                    <tbody className={TABLE_BODY_CLASS}>
                        {dags.map((dag) => {
                            const schedule = scheduleLabel(dag.schedule);

                            return (
                                <tr className={TABLE_ROW_CLASS} key={dag.key}>
                                    <td className={TABLE_TD_CLASS}>
                                        <Link
                                            className="text-[13px] font-semibold text-slate-950 no-underline underline-offset-4 transition-colors hover:text-blue-700 hover:underline dark:text-slate-50 dark:hover:text-blue-400"
                                            params={{ key: dag.key }}
                                            to="/dags/$key"
                                        >
                                            {dag.key}
                                        </Link>
                                        <p className="mt-1 max-w-md text-[12px] leading-5 text-slate-500 dark:text-slate-400">
                                            {dag.description ||
                                                "No description"}
                                        </p>
                                    </td>
                                    <td className={TABLE_TD_CLASS}>
                                        <code className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                            {dag.revision}
                                        </code>
                                    </td>
                                    <td
                                        className={`${TABLE_TD_CLASS} max-w-[220px]`}
                                    >
                                        <span
                                            className="block truncate text-[12px]"
                                            title={schedule}
                                        >
                                            {schedule}
                                        </span>
                                    </td>
                                    <td
                                        className={`${TABLE_TD_CLASS} text-right`}
                                    >
                                        <Button
                                            aria-label={`Run ${dag.key}`}
                                            data-variant="solid"
                                            onClick={() => onRun(dag.key)}
                                        >
                                            Run
                                        </Button>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        </Panel>
    );
}

function DagListBody({
    dags,
    isPending,
    onRun,
}: {
    readonly dags: readonly DagSummary[] | undefined;
    readonly isPending: boolean;
    readonly onRun: (key: string) => Promise<void>;
}) {
    if (isPending) {
        return (
            <Panel>
                <PanelHeader title="Registered DAGs" />
                <EmptyState>Loading DAG catalog...</EmptyState>
            </Panel>
        );
    }

    if (dags === undefined) {
        return null;
    }

    if (dags.length === 0) {
        return (
            <Panel>
                <PanelHeader meta="0 DAGs" title="Registered DAGs" />
                <EmptyState>No DAGs are registered in this Worker.</EmptyState>
            </Panel>
        );
    }

    return <DagCatalog dags={dags} onRun={onRun} />;
}

export function DagListView() {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const dagsQuery = useQuery(orpc.dags.list.queryOptions());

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

    const error = dagsQuery.error ?? createRun.error;

    return (
        <section>
            <PageHeader
                action={
                    <Button
                        aria-label="Refresh DAG catalog"
                        onClick={() => dagsQuery.refetch()}
                    >
                        Refresh
                    </Button>
                }
                description="DAG revisions compiled into this Worker, ready to inspect and run."
                title="DAG catalog"
            />
            <ErrorBanner
                message={error === null ? null : errorMessage(error)}
            />
            <div className="mt-5">
                <DagListBody
                    dags={dagsQuery.data}
                    isPending={dagsQuery.isPending}
                    onRun={async (key) => {
                        await createRun.mutateAsync({ key });
                    }}
                />
            </div>
        </section>
    );
}
