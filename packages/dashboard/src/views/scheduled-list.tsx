import type { DagSummary } from "@badag/runtime/contract";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { Button } from "@ui-sdk/react/button";

import { NextRuns } from "../components/next-runs.tsx";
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
import { errorMessage } from "../format.ts";
import { orpc } from "../orpc.ts";
import { schedulesOf } from "../schedule.ts";

const isScheduled = (dag: DagSummary): boolean =>
    schedulesOf(dag.schedule).length > 0;

function ScheduledTable({ dags }: { readonly dags: readonly DagSummary[] }) {
    const navigate = useNavigate();

    return (
        <Panel>
            <PanelHeader
                meta={`${dags.length} scheduled ${dags.length === 1 ? "DAG" : "DAGs"}`}
                title="Scheduled DAGs"
            />
            <div className={TABLE_WRAPPER_CLASS}>
                <table className={`${TABLE_CLASS} min-w-[860px]`}>
                    <thead>
                        <tr>
                            <th className={`${TABLE_TH_CLASS} w-[38%]`}>DAG</th>
                            <th className={TABLE_TH_CLASS}>Schedule</th>
                            <th className={TABLE_TH_CLASS}>
                                Next planned runs
                            </th>
                            <th className={TABLE_TH_CLASS}>Revision</th>
                            <th className={`${TABLE_TH_CLASS} text-right`}>
                                Actions
                            </th>
                        </tr>
                    </thead>
                    <tbody className={TABLE_BODY_CLASS}>
                        {dags.map((dag) => (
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
                                        {dag.description || "No description"}
                                    </p>
                                </td>
                                <td
                                    className={`${TABLE_TD_CLASS} max-w-[220px]`}
                                >
                                    <span className="block truncate font-mono text-[11px] text-slate-600 dark:text-slate-400">
                                        {schedulesOf(dag.schedule)
                                            .map((entry) =>
                                                entry.timezone === undefined
                                                    ? entry.cron
                                                    : `${entry.cron} (${entry.timezone})`
                                            )
                                            .join(", ")}
                                    </span>
                                </td>
                                <td className={TABLE_TD_CLASS}>
                                    <NextRuns schedule={dag.schedule} />
                                </td>
                                <td className={TABLE_TD_CLASS}>
                                    <code className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                        {dag.revision}
                                    </code>
                                </td>
                                <td className={`${TABLE_TD_CLASS} text-right`}>
                                    <Button
                                        aria-label={`View ${dag.key}`}
                                        onClick={() =>
                                            navigate({
                                                params: { key: dag.key },
                                                to: "/dags/$key",
                                            })
                                        }
                                    >
                                        View
                                    </Button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </Panel>
    );
}

function ScheduledListBody({
    dags,
    isPending,
}: {
    readonly dags: readonly DagSummary[] | undefined;
    readonly isPending: boolean;
}) {
    if (isPending) {
        return (
            <Panel>
                <PanelHeader title="Scheduled DAGs" />
                <EmptyState>Loading schedules...</EmptyState>
            </Panel>
        );
    }

    if (dags === undefined) {
        return null;
    }

    const scheduled = dags.filter(isScheduled);

    if (scheduled.length === 0) {
        return (
            <Panel>
                <PanelHeader meta="0 scheduled DAGs" title="Scheduled DAGs" />
                <EmptyState>
                    No DAG declares a schedule. Add a `schedule` to a DAG to see
                    its upcoming runs here.
                </EmptyState>
            </Panel>
        );
    }

    return <ScheduledTable dags={scheduled} />;
}

export function ScheduledListView() {
    const dagsQuery = useQuery(orpc.dags.list.queryOptions());

    const { error } = dagsQuery;

    return (
        <section>
            <PageHeader
                action={
                    <Button
                        aria-label="Refresh scheduled DAGs"
                        onClick={() => dagsQuery.refetch()}
                    >
                        Refresh
                    </Button>
                }
                description="DAGs with a recurring cron schedule and their next planned runs."
                title="Scheduled DAGs"
            />
            <ErrorBanner
                message={error === null ? null : errorMessage(error)}
            />
            <div className="mt-5">
                <ScheduledListBody
                    dags={dagsQuery.data}
                    isPending={dagsQuery.isPending}
                />
            </div>
        </section>
    );
}
