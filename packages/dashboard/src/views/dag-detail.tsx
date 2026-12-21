import type { DagDetail } from "@badag/runtime/contract";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Button } from "@ui-sdk/react/button";

import { ScheduleRunDialog } from "../components/schedule-run-dialog.tsx";
import {
    Breadcrumbs,
    EmptyState,
    ErrorBanner,
    PageHeader,
    Panel,
    StatGrid,
} from "../components/ui.tsx";
import { RUNS_LIST_INPUT, SCHEDULES_LIST_INPUT } from "../lib/constants.ts";
import { errorMessage } from "../lib/format.ts";
import { orpc } from "../lib/orpc.ts";

function DagDetailBody({
    dag,
    isPending,
    onRun,
    onSchedule,
}: {
    readonly dag: DagDetail | undefined;
    readonly isPending: boolean;
    readonly onRun: () => Promise<void>;
    readonly onSchedule: (cron: string, timezone: string) => Promise<void>;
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

    const revision = (
        <code className="font-mono text-[11px] text-slate-600 dark:text-slate-400">
            {dag.spec.revision}
        </code>
    );

    return (
        <>
            <PageHeader
                action={
                    <div className="flex flex-wrap gap-2">
                        <Button
                            aria-label={`Run ${dag.key}`}
                            data-variant="solid"
                            onClick={onRun}
                        >
                            Run
                        </Button>
                        <ScheduleRunDialog
                            dagKey={dag.key}
                            onSchedule={onSchedule}
                        />
                    </div>
                }
                description={dag.description || "No description"}
                title={dag.key}
            />
            <div className="mt-5">
                <StatGrid
                    items={[
                        { label: "Revision", value: revision },
                        { label: "Nodes", value: dag.spec.nodes.length },
                        { label: "Edges", value: dag.spec.edges.length },
                    ]}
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

    const createSchedule = useMutation({
        ...orpc.schedules.create.mutationOptions(),
        onSuccess: () => {
            void queryClient.invalidateQueries({
                queryKey: orpc.schedules.list.queryKey({
                    input: SCHEDULES_LIST_INPUT,
                }),
            });
            void navigate({ to: "/scheduled" });
        },
    });

    const error = dagQuery.error ?? createRun.error ?? createSchedule.error;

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
                onSchedule={async (cron, timezone) => {
                    await createSchedule.mutateAsync({
                        cron,
                        key: dagKey,
                        timezone,
                    });
                }}
            />
        </section>
    );
}
