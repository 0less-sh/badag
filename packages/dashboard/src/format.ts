// oxlint-disable anti-slop/no-unknown-parameters, anti-slop/no-runtime-typeof -- API display values are untrusted at this boundary and parsed for display only.

import type { DagSchedule, WorkflowEvent } from "@badag/runtime/contract";

export const errorMessage = (error: Error | null | undefined): string => {
    if (error === null || error === undefined) {
        return "Unknown error";
    }

    return error.message;
};

export const formatTime = (value: Date | null | undefined): string => {
    if (value === null || value === undefined) {
        return "—";
    }

    return Number.isNaN(value.getTime())
        ? String(value)
        : value.toLocaleString();
};

export const formatDuration = (
    startedAt: Date | null | undefined,
    finishedAt: Date | null | undefined
): string => {
    if (startedAt === null || startedAt === undefined) {
        return "—";
    }

    if (finishedAt === null || finishedAt === undefined) {
        return "—";
    }

    const seconds = Math.max(
        0,
        Math.round((finishedAt.getTime() - startedAt.getTime()) / 1000)
    );

    if (seconds < 60) {
        return `${seconds}s`;
    }

    const minutes = Math.floor(seconds / 60);
    const remainder = seconds % 60;

    return `${minutes}m ${remainder}s`;
};

export const preview = (value: unknown): string => {
    if (value === undefined || value === null) {
        return "—";
    }

    if (typeof value === "string") {
        return value.length > 120 ? `${value.slice(0, 117)}...` : value;
    }

    try {
        const text = JSON.stringify(value);

        if (text === undefined) {
            return String(value);
        }

        return text.length > 120 ? `${text.slice(0, 117)}...` : text;
    } catch {
        return String(value);
    }
};

export const scheduleLabel = (
    schedule: DagSchedule | readonly DagSchedule[] | undefined
): string => {
    if (schedule === undefined) {
        return "manual";
    }

    const items = Array.isArray(schedule) ? schedule : [schedule];

    return items
        .map((item) =>
            item.timezone === undefined
                ? item.cron
                : `${item.cron} (${item.timezone})`
        )
        .join(", ");
};

export const eventText = (event: WorkflowEvent): string => {
    if (event.data !== null) {
        for (const field of ["message", "error", "reason"]) {
            const value = event.data[field];

            if (typeof value === "string" && value.length > 0) {
                return value;
            }
        }
    }

    if (event.nodeKey === null) {
        return "—";
    }

    return preview(event.data);
};
