import type { DagSchedule } from "@badag/runtime/contract";
import { describe, expect, it } from "vite-plus/test";

import { nextRunsForSchedules, schedulesOf } from "./schedule.ts";

const from = new Date("2026-12-19T12:34:56Z");

describe(nextRunsForSchedules, () => {
    it("computes the next hourly occurrence strictly after the given time", () => {
        const schedule: DagSchedule = { cron: "0 * * * *", timezone: "UTC" };
        const runs = nextRunsForSchedules(schedule, from);

        expect(runs).toHaveLength(1);
        expect(runs[0]?.nextRunAt?.toISOString()).toBe(
            "2026-12-19T13:00:00.000Z"
        );
    });

    it("honors the schedule timezone", () => {
        const schedule: DagSchedule = {
            cron: "0 14 * * 1-5",
            timezone: "Asia/Jakarta",
        };

        const runs = nextRunsForSchedules(schedule, from);

        expect(runs[0]?.nextRunAt?.toISOString()).toBe(
            "2026-12-21T07:00:00.000Z"
        );
    });

    it("returns one entry per declared schedule and none for manual DAGs", () => {
        const schedule: readonly DagSchedule[] = [
            { cron: "0 2 * * *", timezone: "UTC" },
            { cron: "0 14 * * 1-5", timezone: "Asia/Jakarta" },
        ];

        expect(nextRunsForSchedules(schedule, from)).toHaveLength(2);
        expect(schedulesOf(undefined)).toStrictEqual([]);
    });

    it("marks an unparseable cron expression as unschedulable", () => {
        const schedule: DagSchedule = { cron: "not a cron", timezone: "UTC" };
        const runs = nextRunsForSchedules(schedule, from);

        expect(runs).toHaveLength(1);
        expect(runs[0]?.nextRunAt).toBeNull();
    });
});
