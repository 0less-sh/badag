import type { DagRunRecord } from "@badag/runtime/contract";
import { useQuery } from "@tanstack/react-query";

import { RunsTable } from "../components/runs-table.tsx";
import {
    EmptyState,
    ErrorBanner,
    PageHeader,
    Panel,
    PanelHeader,
    SECONDARY_BUTTON_CLASS,
} from "../components/ui.tsx";
import { errorMessage } from "../format.ts";
import { orpc } from "../orpc.ts";
import { RUNS_LIST_INPUT } from "../queries.ts";

const RUNNING_POLL_MS = 3000;

function RunsListBody({
    isPending,
    runs,
}: {
    readonly isPending: boolean;
    readonly runs: readonly DagRunRecord[] | undefined;
}) {
    if (isPending) {
        return (
            <Panel>
                <PanelHeader title="Recent runs" />
                <EmptyState>Loading runs...</EmptyState>
            </Panel>
        );
    }

    if (runs === undefined) {
        return null;
    }

    if (runs.length === 0) {
        return (
            <Panel>
                <PanelHeader meta="0 runs" title="Recent runs" />
                <EmptyState>
                    No runs yet. Start a DAG from the DAG catalog.
                </EmptyState>
            </Panel>
        );
    }

    return (
        <Panel>
            <PanelHeader
                meta={`${runs.length} ${runs.length === 1 ? "run" : "runs"}`}
                title="Recent runs"
            />
            <RunsTable runs={runs} />
        </Panel>
    );
}

export function RunsListView() {
    const runsQuery = useQuery({
        ...orpc.runs.list.queryOptions({ input: RUNS_LIST_INPUT }),
        refetchInterval: (query) =>
            query.state.data?.some((run) => run.status === "running")
                ? RUNNING_POLL_MS
                : false,
    });

    const { error } = runsQuery;

    return (
        <section>
            <PageHeader
                action={
                    <button
                        className={SECONDARY_BUTTON_CLASS}
                        onClick={() => {
                            void runsQuery.refetch();
                        }}
                        type="button"
                    >
                        Refresh
                    </button>
                }
                description="Execution history and live status across all DAG revisions."
                title="Runs"
            />
            <ErrorBanner
                message={error === null ? null : errorMessage(error)}
            />
            <div className="mt-5">
                <RunsListBody
                    isPending={runsQuery.isPending}
                    runs={runsQuery.data}
                />
            </div>
        </section>
    );
}
