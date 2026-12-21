import { compileDags, dag, installRegistry, task } from "@badag/sdk";
import { describe, expect, it } from "vite-plus/test";

import { schema } from "../db/main/index.ts";
import {
    advanceSchedule,
    createSchedule,
    deleteSchedule,
    findDueSchedules,
    findNextScheduleRun,
    listSchedules,
    registerDag,
} from "./catalog.ts";
import type { MainDatabase } from "./catalog.ts";
import { nextCronOccurrence, validateCronSchedule } from "./cron.ts";
import { armSchedulerAlarm, reconcileSchedules } from "./schedule.ts";
import type { ScheduleEffects } from "./schedule.ts";
import { createMainDatabase } from "./test-main-db.ts";

const now = new Date("2026-12-20T12:00:00.000Z");

const fixtureRegistry = () => {
    const source = dag("fixture", {
        defaultInput: { source: "schedule" },
    }).parse`${task("work", { run: () => "ok" })}`;

    const registry = compileDags({ fixture: source });
    installRegistry(registry);

    return registry;
};

async function insertSchedule(
    db: MainDatabase,
    cron = "0 6 * * *",
    timezone = "UTC"
) {
    const [dagRow] = await db
        .insert(schema.dags)
        .values({ description: "Fixture", name: "fixture" })
        .returning();

    if (dagRow === undefined) {
        throw new Error("The DAG fixture could not be stored");
    }

    const [revision] = await db
        .insert(schema.dagRevisions)
        .values({
            dagId: dagRow.id,
            revision: "rev-1",
            spec: {
                edges: [],
                key: "fixture",
                nodes: [],
                revision: "rev-1",
                specVersion: 1,
            },
        })
        .returning();

    if (revision === undefined) {
        throw new Error("The revision fixture could not be stored");
    }

    const schedule = await createSchedule(db, {
        cron,
        dagId: dagRow.id,
        input: { region: "us" },
        nextRunAt: now,
        timezone,
    });

    return { dagRow, revision, schedule };
}

const effectsFixture = () => {
    let alarm: number | null = null;
    const started: number[] = [];

    const effects: ScheduleEffects = {
        deleteAlarm: () => {
            alarm = null;

            return Promise.resolve();
        },
        setAlarm: (time) => {
            alarm = time.getTime();

            return Promise.resolve();
        },
        startRun: (runId) => {
            started.push(runId);

            return Promise.resolve(null);
        },
    };

    return { effects, started, alarm: () => alarm };
};

describe("cron schedules", () => {
    it("stores and lists a valid cron schedule with its next run", async () => {
        const db = createMainDatabase();
        const { schedule } = await insertSchedule(db);

        expect(schedule).toMatchObject({
            cron: "0 6 * * *",
            dagKey: "fixture",
            input: { region: "us" },
            nextRunAt: now,
            timezone: "UTC",
        });
        const schedules = await listSchedules(db, "fixture");

        expect(schedules.map((item) => item.id)).toStrictEqual([schedule.id]);
    });

    it("computes the next occurrence and validates input", () => {
        expect(
            validateCronSchedule("0 14 * * 1-5", "Asia/Jakarta", now)
        ).toStrictEqual({
            nextRunAt: new Date("2026-12-21T07:00:00.000Z"),
            ok: true,
        });
        expect(validateCronSchedule("bad", "UTC", now).ok).toBeFalsy();
        expect(
            validateCronSchedule("0 6 * * *", "Bad/Zone", now).ok
        ).toBeFalsy();
        expect(
            nextCronOccurrence("*/15 * * * *", "UTC", now)?.toISOString()
        ).toBe("2026-12-20T12:15:00.000Z");
    });

    it("arms the earliest future schedule and deletes a schedule", async () => {
        const db = createMainDatabase();
        const { schedule } = await insertSchedule(db);

        const later = await createSchedule(db, {
            cron: "0 7 * * *",
            dagId: schedule.dagId,
            nextRunAt: new Date("2026-12-21T07:00:00.000Z"),
            timezone: "UTC",
        });

        const { effects, alarm } = effectsFixture();

        await armSchedulerAlarm(db, effects, now);
        expect(alarm()).toBe(now.getTime());

        await advanceSchedule(
            db,
            schedule.id,
            new Date("2026-12-21T08:00:00.000Z")
        );
        await armSchedulerAlarm(db, effects, now);
        expect(alarm()).toBe(later.nextRunAt.getTime());
        await expect(findNextScheduleRun(db, now)).resolves.toStrictEqual(
            later.nextRunAt
        );

        await deleteSchedule(db, later.id);
        await armSchedulerAlarm(db, effects, now);
        expect(alarm()).toBe(new Date("2026-12-21T08:00:00.000Z").getTime());
        await expect(listSchedules(db, "fixture")).resolves.toHaveLength(1);
    });

    it("starts one run for a due schedule and advances it", async () => {
        const db = createMainDatabase();
        const registry = fixtureRegistry();
        const entry = registry.byKey.get("fixture");

        if (entry === undefined) {
            throw new Error("The fixture DAG registry entry is missing");
        }

        await registerDag(db, entry);

        const schedule = await createSchedule(db, {
            cron: "*/15 * * * *",
            dagId: 1,
            input: { region: "us" },
            nextRunAt: now,
            timezone: "UTC",
        });

        const { effects, started, alarm } = effectsFixture();

        await reconcileSchedules(db, effects, now.getTime());

        const runs = await db.select().from(schema.dagRuns);
        const schedules = await listSchedules(db);
        const due = await findDueSchedules(db, now);

        expect(started).toStrictEqual([1]);
        expect(runs).toHaveLength(1);
        expect(runs[0]).toMatchObject({
            input: { region: "us" },
            runKey: `schedule:${schedule.id}:${now.toISOString()}`,
            triggerType: "schedule",
        });
        expect({
            alarm: alarm(),
            due: due.length,
            next: schedules[0]?.nextRunAt,
        }).toStrictEqual({
            alarm: new Date("2026-12-20T12:15:00.000Z").getTime(),
            due: 0,
            next: new Date("2026-12-20T12:15:00.000Z"),
        });
    });
});
