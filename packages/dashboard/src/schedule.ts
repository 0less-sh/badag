import type { DagSchedule } from "@badag/runtime/contract";
import { CronExpressionParser } from "cron-parser";

export interface ScheduledEntry {
    readonly cron: string;
    readonly nextRunAt: Date | null;
    readonly timezone: string;
}

const isScheduleList = (
    value: DagSchedule | readonly DagSchedule[]
): value is readonly DagSchedule[] => Array.isArray(value);

export const schedulesOf = (
    schedule: DagSchedule | readonly DagSchedule[] | undefined
): readonly DagSchedule[] => {
    if (schedule === undefined) {
        return [];
    }

    return isScheduleList(schedule) ? schedule : [schedule];
};

export const scheduleTimezone = (schedule: DagSchedule): string =>
    schedule.timezone ?? "UTC";

export const nextRunForSchedule = (
    schedule: DagSchedule,
    from: Date
): Date | null => {
    const timezone = scheduleTimezone(schedule);

    try {
        const expression = CronExpressionParser.parse(schedule.cron, {
            currentDate: from,
            tz: timezone,
        });

        return expression.next().toDate();
    } catch {
        return null;
    }
};

export const nextRunsForSchedules = (
    schedule: DagSchedule | readonly DagSchedule[] | undefined,
    from = new Date()
): readonly ScheduledEntry[] =>
    schedulesOf(schedule).map((item) => ({
        cron: item.cron,
        nextRunAt: nextRunForSchedule(item, from),
        timezone: scheduleTimezone(item),
    }));
