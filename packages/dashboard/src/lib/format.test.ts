import type { WorkflowEvent } from "@badag/runtime/contract";
import { describe, expect, it } from "vite-plus/test";

import {
    errorMessage,
    eventText,
    formatDuration,
    formatTime,
    preview,
} from "./format.ts";

const event = (overrides: Partial<WorkflowEvent>): WorkflowEvent => ({
    attempt: 1,
    createdAt: new Date("2026-01-01T00:00:00Z"),
    data: null,
    id: 1,
    nodeKey: null,
    type: "node-log",
    ...overrides,
});

describe("format", () => {
    it("uses a fallback for missing errors and timestamps", () => {
        expect([errorMessage(null), errorMessage(undefined)]).toStrictEqual([
            "Unknown error",
            "Unknown error",
        ]);
        expect(errorMessage(new Error("boom"))).toBe("boom");
        expect([
            formatTime(null),
            formatTime(new Date(Number.NaN)),
        ]).toStrictEqual(["—", "Invalid Date"]);
    });

    it("formats durations in seconds and minutes", () => {
        const start = new Date("2026-01-01T00:00:00Z");

        expect(formatDuration(null, start)).toBe("—");
        expect(formatDuration(start, null)).toBe("—");
        expect(formatDuration(start, new Date("2026-01-01T00:00:05Z"))).toBe(
            "5s"
        );
        expect(formatDuration(start, new Date("2026-01-01T00:01:05Z"))).toBe(
            "1m 5s"
        );
        expect(formatDuration(start, new Date("2026-01-01T00:00:00Z"))).toBe(
            "0s"
        );
    });

    it("previews short strings and objects", () => {
        expect(preview(null)).toBe("—");
        expect(preview(undefined)).toBe("—");
        expect(preview("short")).toBe("short");
        expect(preview({ ok: true })).toBe('{"ok":true}');
    });

    it("truncates long previews", () => {
        expect(preview("x".repeat(130))).toBe(`${"x".repeat(117)}...`);
        expect(preview({ long: "y".repeat(130) })).toBe(
            `${JSON.stringify({ long: "y".repeat(130) }).slice(0, 117)}...`
        );
    });

    it("prefers message, error, and reason fields for event text", () => {
        expect(eventText(event({ data: { message: "hello" } }))).toBe("hello");
        expect(eventText(event({ data: { error: "failed" } }))).toBe("failed");
        expect(eventText(event({ data: { reason: "skipped" } }))).toBe(
            "skipped"
        );
        expect(eventText(event({ nodeKey: null }))).toBe("—");
        expect(
            eventText(event({ data: { value: 1 }, nodeKey: "extract" }))
        ).toBe('{"value":1}');
    });
});
