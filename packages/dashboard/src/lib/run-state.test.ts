import type {
    WorkflowEvent,
    WorkflowNode,
    WorkflowRun,
} from "@badag/runtime/contract";
import { describe, expect, it } from "vite-plus/test";

import { applyEventToState, mergeStreamEvent } from "./run-state.ts";
import type { LiveRun, RunState } from "./run-state.ts";

const node: WorkflowNode = {
    attempt: 1,
    config: {},
    createdAt: new Date("2026-01-01T00:00:00Z"),
    error: null,
    finishedAt: null,
    key: "extract",
    output: null,
    position: 0,
    reason: null,
    retries: 0,
    role: "compute",
    routes: [],
    startedAt: null,
    status: "pending",
    targeted: true,
    triggerRule: "all_success",
    type: "task",
    updatedAt: new Date("2026-01-01T00:00:00Z"),
    wakeAt: null,
};

const run: WorkflowRun = {
    createdAt: new Date("2026-01-01T00:00:00Z"),
    dagKey: "alpha",
    error: null,
    finishedAt: null,
    id: 1,
    input: null,
    output: null,
    revision: "rev-1",
    startedAt: null,
    status: "running",
    updatedAt: new Date("2026-01-01T00:00:00Z"),
};

const state: RunState = { nodes: [node], run };

const event = (overrides: Partial<WorkflowEvent>): WorkflowEvent => ({
    attempt: 1,
    createdAt: new Date("2026-01-01T00:00:01Z"),
    data: null,
    id: 1,
    nodeKey: "extract",
    type: "node-started",
    ...overrides,
});

describe("run-state", () => {
    it("applies node events and preserves unrelated state", () => {
        const next = applyEventToState(
            state,
            event({
                data: { error: "bad", reason: "retry" },
                type: "node-failed",
            })
        );

        expect(next.run).toBe(state.run);
        expect(next.nodes[0]?.status).toBe("failed");
        expect(next.nodes[0]?.error).toBe("bad");
        expect(next.nodes[0]?.reason).toBe("retry");
        expect(next.nodes[0]?.updatedAt).toStrictEqual(
            new Date("2026-01-01T00:00:01Z")
        );
    });

    it("applies run events and ignores unknown events", () => {
        const next = applyEventToState(
            state,
            event({ nodeKey: null, type: "run-succeeded" })
        );

        expect(next.run.status).toBe("succeeded");
        expect(next.run.updatedAt).toStrictEqual(
            new Date("2026-01-01T00:00:01Z")
        );

        const unchanged = applyEventToState(
            state,
            event({ nodeKey: null, type: "route-selected" })
        );

        expect(unchanged).toBe(state);
    });

    it("merges events and deduplicates by id", () => {
        const live: LiveRun = {
            events: [],
            nodes: state.nodes,
            run: state.run,
        };

        const first = mergeStreamEvent(live, event({ id: 1 }));
        const duplicate = mergeStreamEvent(first, event({ id: 1 }));

        const second = mergeStreamEvent(
            first,
            event({ id: 2, type: "node-succeeded" })
        );

        expect(first.events).toHaveLength(1);
        expect(duplicate).toBe(first);
        expect(second.events).toHaveLength(2);
        expect(second.nodes[0]?.status).toBe("succeeded");
    });
});
