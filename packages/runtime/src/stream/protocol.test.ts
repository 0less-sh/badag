import { describe, expect, it } from "vite-plus/test";

import type {
    WorkflowEventRow,
    WorkflowNodeRow,
    WorkflowRunRow,
} from "../runtime/types.ts";
import { eventFrame, runIdFromEventsPath, snapshotFrame } from "./protocol.ts";
import type { RunStreamMessage } from "./protocol.ts";

const createdAt = new Date("2026-01-02T03:04:05.000Z");

const run: WorkflowRunRow = {
    createdAt,
    dagKey: "etl",
    error: null,
    finishedAt: null,
    id: 7,
    input: null,
    output: null,
    revision: "abc",
    startedAt: createdAt,
    status: "running",
    updatedAt: createdAt,
};

const node: WorkflowNodeRow = {
    attempt: 1,
    config: {},
    createdAt,
    error: null,
    finishedAt: null,
    key: "extract",
    output: null,
    position: 0,
    reason: null,
    retries: 0,
    role: "compute",
    routes: [],
    startedAt: createdAt,
    status: "running",
    targeted: false,
    triggerRule: "all_success",
    type: "task",
    updatedAt: createdAt,
    wakeAt: null,
};

const event: WorkflowEventRow = {
    attempt: 1,
    createdAt,
    data: { message: "pulled 42 rows" },
    id: 3,
    nodeKey: "extract",
    type: "node-log",
};

/** Decode a frame the way a client does: `JSON.parse` yields the wire shape. */
const decode = (frame: string): RunStreamMessage => JSON.parse(frame);

describe(runIdFromEventsPath, () => {
    it("reads the run id from the stream path", () => {
        expect(runIdFromEventsPath("/api/runs/42/events")).toBe(42);
    });

    it("rejects paths that are not a run stream", () => {
        expect(runIdFromEventsPath("/api/runs/42")).toBeUndefined();
        expect(runIdFromEventsPath("/api/dags/etl/events")).toBeUndefined();
        expect(runIdFromEventsPath("/api/runs/x/events")).toBeUndefined();
    });
});

describe("stream frames", () => {
    it("encodes an event frame with its id and JSON dates", () => {
        const frame = decode(eventFrame(event));

        expect(frame.type).toBe("event");

        if (frame.type !== "event") {
            throw new Error("expected an event frame");
        }

        expect(frame.event).toMatchObject({
            createdAt: "2026-01-02T03:04:05.000Z",
            data: { message: "pulled 42 rows" },
            id: 3,
            nodeKey: "extract",
            type: "node-log",
        });
    });

    it("encodes a snapshot frame without event history", () => {
        const frame = decode(snapshotFrame({ nodes: [node], run }));

        expect(frame.type).toBe("snapshot");

        if (frame.type !== "snapshot") {
            throw new Error("expected a snapshot frame");
        }

        expect(frame.snapshot.run).toMatchObject({ dagKey: "etl", id: 7 });
        expect(frame.snapshot.nodes).toHaveLength(1);
        expect(frame.snapshot.nodes[0]).toMatchObject({
            key: "extract",
            status: "running",
        });
    });
});
