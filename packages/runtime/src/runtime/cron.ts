import { CronExpressionParser } from "cron-parser";

export type CronValidationResult =
    | { readonly error: string; readonly ok: false }
    | { readonly nextRunAt: Date; readonly ok: true };

const FIVE_FIELD_COUNT = 5;

// Five-field expressions use numeric values, three-letter names in month and
// weekday fields, ranges, lists, and positive steps. `cron-parser` also
// accepts extensions such as `?`, `L`, `#`, and predefined aliases that do not
// fit the five-field contract, so reject those before parsing.
const isAtom = (atom: string, allowNames: boolean): boolean =>
    atom === "*" ||
    /^[0-9]+$/u.test(atom) ||
    (allowNames && /^[A-Za-z]{3}$/u.test(atom));

const isField = (field: string, allowNames: boolean): boolean =>
    field.split(",").every((part) => {
        const [base, step, extra] = part.split("/");

        if (extra !== undefined) {
            return false;
        }

        if (step !== undefined && !/^[1-9][0-9]*$/u.test(step)) {
            return false;
        }

        const range = base.split("-");

        return (
            range.length <= 2 &&
            range.every((atom) => atom.length > 0 && isAtom(atom, allowNames))
        );
    });

const normalizeCronExpression = (cron: string): string | undefined => {
    const expression = cron.trim();

    if (expression.length === 0 || expression.startsWith("@")) {
        return undefined;
    }

    const fields = expression.split(/\s+/u);

    if (fields.length !== FIVE_FIELD_COUNT) {
        return undefined;
    }

    const [minute, hour, day, month, weekday] = fields;

    if (
        !isField(minute, false) ||
        !isField(hour, false) ||
        !isField(day, false) ||
        !isField(month, true) ||
        !isField(weekday, true)
    ) {
        return undefined;
    }

    return `0 ${fields.join(" ")}`;
};

/** Validate a five-field cron expression independently of its timezone. */
export const cronExpressionError = (cron: string): string | null => {
    const expression = cron.trim();

    if (expression.length === 0) {
        return "Enter a cron expression.";
    }

    const normalized = normalizeCronExpression(expression);

    if (normalized === undefined) {
        return "Enter a valid cron expression.";
    }

    try {
        CronExpressionParser.parse(normalized, { tz: "UTC" });
    } catch {
        return "Enter a valid cron expression.";
    }

    return null;
};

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
    const normalized = normalizeCronExpression(cron);

    if (normalized === undefined || !isValidTimezone(timezone)) {
        return undefined;
    }

    try {
        const next = CronExpressionParser.parse(normalized, {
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
    const cronError = cronExpressionError(cron);

    if (cronError !== null) {
        return { error: cronError, ok: false };
    }

    const zone = timezone.trim();

    if (!isValidTimezone(zone)) {
        return { error: "Enter a valid timezone.", ok: false };
    }

    const nextRunAt = nextCronOccurrence(cron, zone, now);

    if (nextRunAt === undefined) {
        return { error: "Enter a valid cron expression.", ok: false };
    }

    return { nextRunAt, ok: true };
};
