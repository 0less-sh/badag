import { getRegistry } from "@badag/sdk";

import { constants as mainConstants } from "../db/main/index.ts";
import {
    advanceSchedule,
    createRun,
    findDueSchedules,
    findNextScheduleRun,
    registerDag,
} from "./catalog.ts";
import type { MainDatabase, ScheduleRecord } from "./catalog.ts";
import { nextCronOccurrence } from "./cron.ts";

export interface ScheduleEffects {
    readonly deleteAlarm: () => Promise<void>;
    readonly setAlarm: (time: Date) => Promise<void>;
    readonly startRun: (runId: number) => Promise<unknown>;
}

export async function fireSchedule(
    db: MainDatabase,
    effects: ScheduleEffects,
    schedule: ScheduleRecord,
    now: number
): Promise<void> {
    const slot = schedule.nextRunAt;
    const entry = getRegistry().byKey.get(schedule.dagKey);

    if (entry !== undefined) {
        const revision = await registerDag(db, entry);

        const run = await createRun(db, {
            dagId: revision.dagId,
            input: schedule.input ?? entry.defaultInput ?? null,
            revisionId: revision.revisionId,
            runKey: `schedule:${schedule.id}:${slot.toISOString()}`,
            triggerType: mainConstants.ENUM_DAG_RUN_TRIGGER.Schedule,
        });

        await effects.startRun(run.id);
    }

    const next = nextCronOccurrence(
        schedule.cron,
        schedule.timezone,
        new Date(now)
    );

    if (next !== undefined) {
        await advanceSchedule(db, schedule.id, next);
    }
}

export async function armSchedulerAlarm(
    db: MainDatabase,
    effects: ScheduleEffects,
    now: Date
): Promise<void> {
    const due = await findDueSchedules(db, now);

    if (due.length > 0) {
        await effects.setAlarm(now);

        return;
    }

    const next = await findNextScheduleRun(db, now);

    if (next === undefined) {
        await effects.deleteAlarm();

        return;
    }

    await effects.setAlarm(next);
}

export async function reconcileSchedules(
    db: MainDatabase,
    effects: ScheduleEffects,
    now: number
): Promise<void> {
    const due = await findDueSchedules(db, new Date(now));

    for (const schedule of due) {
        // Due schedules fire in order so each alarm advances deterministically.
        // oxlint-disable-next-line eslint/no-await-in-loop
        await fireSchedule(db, effects, schedule, now);
    }

    await armSchedulerAlarm(db, effects, new Date(now));
}
