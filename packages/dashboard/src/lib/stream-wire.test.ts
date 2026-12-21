import type { StreamSnapshot } from "@badag/runtime/stream/protocol";
import { describe, expect, it } from "vite-plus/test";

import { fromWireEvent, fromWireSnapshot } from "./stream-wire.ts";
import type { RunStreamEvent } from "./stream-wire.ts";

const snapshot: StreamSnapshot = {
    nodes: [
        {
            attempt: 1,
            config: {},
            createdAt: "2026-01-01T00:00:00.000Z",
            error: null,
            finishedAt: null,
            key: "extract",
            output: null,
            position: 0,
            reason: null,
            retries: 0,
            role: "compute",
            routes: ["done"],
            startedAt: "2026-01-01T00:00:01.000Z",
            status: "running",
            targeted: true,
            triggerRule: "all_success",
            type: "task",
            updatedAt: "2026-01-01T00:00:02.000Z",
            wakeAt: null,
        },
    ],
    run: {
        createdAt: "2026-01-01T00:00:00.000Z",
        dagKey: "alpha",
        error: null,
        finishedAt: null,
        id: 1,
        input: null,
        output: null,
        revision: "rev-1",
        startedAt: "2026-01-01T00:00:01.000Z",
        status: "running",
        updatedAt: "2026-01-01T00:00:02.000Z",
    },
};

describe("stream-wire", () => {
    it("converts snapshot dates to Date objects and keeps node routes", () => {
        const converted = fromWireSnapshot(snapshot);

        expect({
            finishedAt: converted.run.finishedAt,
            nodeCreatedAt: converted.nodes[0]?.createdAt instanceof Date,
            nodeUpdatedAt: converted.nodes[0]?.updatedAt instanceof Date,
            routes: converted.nodes[0]?.routes,
            runCreatedAt: converted.run.createdAt instanceof Date,
            runStartedAt: converted.run.startedAt instanceof Date,
        }).toStrictEqual({
            finishedAt: null,
            nodeCreatedAt: true,
            nodeUpdatedAt: true,
            routes: ["done"],
            runCreatedAt: true,
            runStartedAt: true,
        });
    });

    it("converts event timestamps to Date", () => {
        const wireEvent: RunStreamEvent = {
            attempt: 1,
            createdAt: "2026-01-01T00:00:03.000Z",
            data: { message: "done" },
            id: 2,
            nodeKey: "extract",
            type: "node-succeeded",
        };

        const converted = fromWireEvent(wireEvent);

        expect(converted.createdAt).toBeInstanceOf(Date);
        expect(converted.createdAt.toISOString()).toBe(
            "2026-01-01T00:00:03.000Z"
        );
        expect(converted.data).toStrictEqual({ message: "done" });
    });
});
