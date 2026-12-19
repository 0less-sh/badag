import type { DagSchedule } from "@badag/runtime/contract";

import { nextRunsForSchedules } from "../schedule.ts";

const formatNextRun = (date: Date): string =>
    date.toLocaleString(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
    });

export function NextRuns({
    schedule,
}: {
    readonly schedule: DagSchedule | readonly DagSchedule[] | undefined;
}) {
    const entries = nextRunsForSchedules(schedule);

    if (entries.length === 0) {
        return (
            <span className="text-[12px] text-slate-500 dark:text-slate-400">
                Manual
            </span>
        );
    }

    return (
        <ul className="grid gap-1">
            {entries.map((entry) => (
                <li key={`${entry.cron}|${entry.timezone}`}>
                    <time
                        className="text-[12px] whitespace-nowrap text-slate-800 tabular-nums dark:text-slate-200"
                        dateTime={entry.nextRunAt?.toISOString()}
                    >
                        {entry.nextRunAt === null
                            ? "Unschedulable"
                            : formatNextRun(entry.nextRunAt)}
                    </time>
                </li>
            ))}
        </ul>
    );
}
