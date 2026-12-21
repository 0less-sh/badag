import { describe, expect, it } from "vite-plus/test";

import {
    cronExpressionError,
    isValidTimezone,
    nextCronOccurrence,
    validateCronSchedule,
} from "./cron.ts";

const now = new Date("2026-12-20T12:00:00.000Z");

describe(validateCronSchedule, () => {
    it("accepts a valid expression and computes its next UTC occurrence", () => {
        const result = validateCronSchedule("0 6 * * *", "UTC", now);

        expect(result).toStrictEqual({
            nextRunAt: new Date("2026-12-21T06:00:00.000Z"),
            ok: true,
        });
    });

    it("uses the selected IANA timezone", () => {
        const result = validateCronSchedule(
            "0 14 * * 1-5",
            "Asia/Jakarta",
            now
        );

        expect(result).toStrictEqual({
            nextRunAt: new Date("2026-12-21T07:00:00.000Z"),
            ok: true,
        });
    });

    it("rejects blank expressions, invalid expressions, and bad timezones", () => {
        expect(validateCronSchedule(" ", "UTC", now)).toStrictEqual({
            error: "Enter a cron expression.",
            ok: false,
        });
        expect(validateCronSchedule("not a cron", "UTC", now)).toStrictEqual({
            error: "Enter a valid cron expression.",
            ok: false,
        });
        expect(
            validateCronSchedule("0 6 * * *", "Bad/Zone", now)
        ).toStrictEqual({ error: "Enter a valid timezone.", ok: false });
        expect(isValidTimezone("UTC")).toBeTruthy();
    });

    it("requires exactly five fields and rejects predefined aliases", () => {
        for (const expression of [
            "0 6 * *",
            "0 6 * * * *",
            "@daily",
            "0 6 * * * * *",
            "0 6 5-1 * *",
            "60 * * * *",
            "0 6 * * ?",
            "0 6 L * *",
            "0 6 * * 1#2",
            "0 6 * * 1L",
        ]) {
            expect(cronExpressionError(expression)).toBe(
                "Enter a valid cron expression."
            );
            expect(validateCronSchedule(expression, "UTC", now).ok).toBeFalsy();
            expect(nextCronOccurrence(expression, "UTC", now)).toBeUndefined();
        }

        expect(cronExpressionError("")).toBe("Enter a cron expression.");
        expect(cronExpressionError("0 6 * * 1-5")).toBeNull();
        expect(cronExpressionError("0 6 * JAN MON-FRI")).toBeNull();
    });

    it("computes the next occurrence strictly after the supplied time", () => {
        expect(
            nextCronOccurrence(
                "*/15 * * * *",
                "UTC",
                new Date("2026-12-20T12:00:00.000Z")
            )?.toISOString()
        ).toBe("2026-12-20T12:15:00.000Z");
    });
});
