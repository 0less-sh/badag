import { CronExpressionParser } from "cron-parser";

export type CronValidationResult =
    | { readonly error: string; readonly ok: false }
    | { readonly nextRunAt: Date; readonly ok: true };

export const isValidTimezone = (timezone: string): boolean => {
    try {
        const formatter = new Intl.DateTimeFormat("en-US", {
            timeZone: timezone,
        });

        return formatter.resolvedOptions().timeZone.length > 0;
    } catch {
        return false;
    }
};

export const nextCronOccurrence = (
    cron: string,
    timezone: string,
    from: Date
): Date | undefined => {
    try {
        const next = CronExpressionParser.parse(cron, {
            currentDate: from,
            tz: timezone,
        })
            .next()
            .toDate();

        return Number.isNaN(next.getTime()) ? undefined : next;
    } catch {
        return undefined;
    }
};

export const validateCronSchedule = (
    cron: string,
    timezone: string,
    now = new Date()
): CronValidationResult => {
    const expression = cron.trim();

    if (expression.length === 0) {
        return { error: "Enter a cron expression.", ok: false };
    }

    if (!isValidTimezone(timezone)) {
        return { error: "Enter a valid timezone.", ok: false };
    }

    const nextRunAt = nextCronOccurrence(expression, timezone, now);

    if (nextRunAt === undefined) {
        return { error: "Enter a valid cron expression.", ok: false };
    }

    return { nextRunAt, ok: true };
};
