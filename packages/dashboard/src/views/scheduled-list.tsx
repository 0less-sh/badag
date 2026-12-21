import type { ScheduleRecord } from "@badag/runtime/contract";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
    AlertDialog,
    AlertDialogBackdrop,
    AlertDialogClose,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogTitle,
    AlertDialogTrigger,
} from "@ui-sdk/react/alert-dialog";
import { Button } from "@ui-sdk/react/button";

import {
    LINK_CLASS,
    SCHEDULES_TABLE_MIN_WIDTH_CLASS,
    TABLE_BODY_CLASS,
    TABLE_CLASS,
    TABLE_ROW_CLASS,
    TABLE_TD_CLASS,
    TABLE_TH_CLASS,
    TABLE_WRAPPER_CLASS,
} from "../components/constants.ts";
import {
    EmptyState,
    ErrorBanner,
    PageHeader,
    Panel,
    PanelHeader,
} from "../components/ui.tsx";
import { SCHEDULES_LIST_INPUT, SCHEDULES_POLL_MS } from "../lib/constants.ts";
import { errorMessage, formatTime } from "../lib/format.ts";
import { orpc } from "../lib/orpc.ts";

function DeleteScheduleDialog({
    onDelete,
    schedule,
}: {
    readonly onDelete: () => Promise<void>;
    readonly schedule: ScheduleRecord;
}) {
    return (
        <AlertDialog>
            <AlertDialogTrigger
                aria-label={`Delete schedule ${schedule.id}`}
                data-variant="destructive"
            >
                Delete schedule
            </AlertDialogTrigger>
            <AlertDialogBackdrop />
            <AlertDialogContent>
                <div className="grid gap-1.5">
                    <AlertDialogTitle>
                        Delete schedule #{schedule.id}?
                    </AlertDialogTitle>
                    <AlertDialogDescription className="mt-0">
                        Future runs from {schedule.cron} in {schedule.timezone}{" "}
                        will stop.
                    </AlertDialogDescription>
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                    <AlertDialogClose>Keep schedule</AlertDialogClose>
                    <AlertDialogClose
                        action={onDelete}
                        data-agent-confirm={`Deletes schedule #${schedule.id} for ${schedule.dagKey}`}
                        data-variant="destructive"
                        value="confirm"
                    >
                        Delete schedule
                    </AlertDialogClose>
                </div>
            </AlertDialogContent>
        </AlertDialog>
    );
}

function SchedulesTable({
    onDelete,
    schedules,
}: {
    readonly onDelete: (id: number) => Promise<void>;
    readonly schedules: readonly ScheduleRecord[];
}) {
    return (
        <Panel>
            <PanelHeader
                meta={`${schedules.length} ${schedules.length === 1 ? "schedule" : "schedules"}`}
                title="Cron schedules"
            />
            <div className={TABLE_WRAPPER_CLASS}>
                <table
                    className={`${TABLE_CLASS} ${SCHEDULES_TABLE_MIN_WIDTH_CLASS}`}
                >
                    <thead>
                        <tr>
                            <th className={TABLE_TH_CLASS}>DAG</th>
                            <th className={TABLE_TH_CLASS}>Cron</th>
                            <th className={TABLE_TH_CLASS}>Timezone</th>
                            <th className={TABLE_TH_CLASS}>Next run</th>
                            <th className={`${TABLE_TH_CLASS} text-right`}>
                                Actions
                            </th>
                        </tr>
                    </thead>
                    <tbody className={TABLE_BODY_CLASS}>
                        {schedules.map((schedule) => (
                            <tr className={TABLE_ROW_CLASS} key={schedule.id}>
                                <td className={TABLE_TD_CLASS}>
                                    <Link
                                        className={LINK_CLASS}
                                        params={{ key: schedule.dagKey }}
                                        to="/dags/$key"
                                    >
                                        {schedule.dagKey}
                                    </Link>
                                </td>
                                <td className={TABLE_TD_CLASS}>
                                    <code className="font-mono text-[12px]">
                                        {schedule.cron}
                                    </code>
                                </td>
                                <td className={TABLE_TD_CLASS}>
                                    <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                        {schedule.timezone}
                                    </span>
                                </td>
                                <td className={TABLE_TD_CLASS}>
                                    <time
                                        className="text-[12px] whitespace-nowrap text-slate-700 tabular-nums dark:text-slate-300"
                                        dateTime={schedule.nextRunAt.toISOString()}
                                    >
                                        {formatTime(schedule.nextRunAt)}
                                    </time>
                                </td>
                                <td className={`${TABLE_TD_CLASS} text-right`}>
                                    <DeleteScheduleDialog
                                        onDelete={() => onDelete(schedule.id)}
                                        schedule={schedule}
                                    />
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </Panel>
    );
}

function SchedulesBody({
    isPending,
    onDelete,
    schedules,
}: {
    readonly isPending: boolean;
    readonly onDelete: (id: number) => Promise<void>;
    readonly schedules: readonly ScheduleRecord[] | undefined;
}) {
    if (isPending) {
        return (
            <Panel>
                <PanelHeader title="Cron schedules" />
                <EmptyState>Loading schedules...</EmptyState>
            </Panel>
        );
    }

    if (schedules === undefined) {
        return null;
    }

    if (schedules.length === 0) {
        return (
            <Panel>
                <PanelHeader meta="0 schedules" title="Cron schedules" />
                <EmptyState>
                    No cron schedules yet. Use Schedule on a DAG to create one.
                </EmptyState>
            </Panel>
        );
    }

    return <SchedulesTable onDelete={onDelete} schedules={schedules} />;
}

export function ScheduledListView() {
    const queryClient = useQueryClient();

    const queryKey = orpc.schedules.list.queryKey({
        input: SCHEDULES_LIST_INPUT,
    });

    const schedulesQuery = useQuery({
        ...orpc.schedules.list.queryOptions({ input: SCHEDULES_LIST_INPUT }),
        refetchInterval: SCHEDULES_POLL_MS,
    });

    const deleteSchedule = useMutation({
        ...orpc.schedules.delete.mutationOptions(),
        onSuccess: (schedule) => {
            queryClient.setQueryData(
                queryKey,
                (current: readonly ScheduleRecord[] | undefined) =>
                    current?.filter((item) => item.id !== schedule.id)
            );
            void queryClient.invalidateQueries({ queryKey });
        },
    });

    const error = schedulesQuery.error ?? deleteSchedule.error;

    return (
        <section>
            <PageHeader
                action={
                    <Button
                        aria-label="Refresh schedules"
                        onClick={() => schedulesQuery.refetch()}
                    >
                        Refresh
                    </Button>
                }
                description="Cron schedules and their next run time."
                title="Schedules"
            />
            <ErrorBanner
                message={error === null ? null : errorMessage(error)}
            />
            <div className="mt-5">
                <SchedulesBody
                    isPending={schedulesQuery.isPending}
                    onDelete={async (id) => {
                        await deleteSchedule.mutateAsync({ id });
                    }}
                    schedules={schedulesQuery.data}
                />
            </div>
        </section>
    );
}
