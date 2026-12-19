import type { DagDetail } from "@badag/runtime/contract";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Button } from "@ui-sdk/react/button";

import { NextRuns } from "../components/next-runs.tsx";
import {
    Breadcrumbs,
    EmptyState,
    ErrorBanner,
    PageHeader,
    Panel,
    StatGrid,
} from "../components/ui.tsx";
import { errorMessage, scheduleLabel } from "../format.ts";
import { orpc } from "../orpc.ts";
import { RUNS_LIST_INPUT } from "../queries.ts";
import { schedulesOf } from "../schedule.ts";

function DagDetailBody({
    dag,
    isPending,
    onRun,
}: {
    readonly dag: DagDetail | undefined;
    readonly isPending: boolean;
    readonly onRun: () => Promise<void>;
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

    const scheduled = schedulesOf(dag.schedule).length > 0;

    const revision = (
        <code className="font-mono text-[11px] text-slate-600 dark:text-slate-400">
            {dag.spec.revision}
        </code>
    );

    return (
        <>
            <PageHeader
                action={
                    <Button
                        aria-label={`Run ${dag.key}`}
                        data-variant="solid"
                        onClick={onRun}
                    >
                        Run
                    </Button>
                }
                description={dag.description || "No description"}
                title={dag.key}
            />
            <div className="mt-5">
                <StatGrid
                    items={
                        scheduled
                            ? [
                                  { label: "Revision", value: revision },
                                  {
                                      label: "Schedule",
                                      value: scheduleLabel(dag.schedule),
                                  },
                                  {
                                      label: "Next planned run",
                                      value: (
                                          <NextRuns schedule={dag.schedule} />
                                      ),
                                  },
                              ]
                            : [
                                  { label: "Revision", value: revision },
                                  {
                                      label: "Schedule",
                                      value: scheduleLabel(dag.schedule),
                                  },
                              ]
                    }
                />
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
            <Breadcrumbs current={dagKey} parentLabel="DAGs" parentTo="/" />
            <ErrorBanner
                message={error === null ? null : errorMessage(error)}
            />
            <DagDetailBody
                dag={dagQuery.data}
                isPending={dagQuery.isPending}
                onRun={async () => {
                    await createRun.mutateAsync({ key: dagKey });
                }}
            />
        </section>
    );
}
