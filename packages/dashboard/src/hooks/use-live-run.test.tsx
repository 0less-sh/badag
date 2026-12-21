import type { WorkflowSnapshot } from "@badag/runtime/contract";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from "vite-plus/test";

import { useLiveRun } from "./use-live-run.ts";

class FakeSocket {
    static instances: FakeSocket[] = [];
    readonly url: string;
    closed = false;
    private readonly listeners = new Map<string, Set<(event: Event) => void>>();

    constructor(url: string) {
        this.url = url;
        FakeSocket.instances.push(this);
    }

    addEventListener(type: string, listener: (event: Event) => void) {
        const listeners = this.listeners.get(type) ?? new Set();
        listeners.add(listener);
        this.listeners.set(type, listeners);
    }

    emit(type: string, event: Event = new Event(type)) {
        for (const listener of this.listeners.get(type) ?? []) {
            listener(event);
        }
    }

    close() {
        this.closed = true;
    }

    message(data: string) {
        this.emit("message", new MessageEvent("message", { data }));
    }
}

const workflow: WorkflowSnapshot = {
    events: [],
    nodes: [],
    run: {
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
    },
};

describe(useLiveRun, () => {
    const originalWebSocket = globalThis.WebSocket;

    beforeEach(() => {
        FakeSocket.instances = [];
        Object.defineProperty(globalThis, "WebSocket", {
            configurable: true,
            value: FakeSocket,
        });
    });

    afterEach(() => {
        Object.defineProperty(globalThis, "WebSocket", {
            configurable: true,
            value: originalWebSocket,
        });
        vi.useRealTimers();
    });

    it("exposes the initial workflow state", () => {
        const client = new QueryClient();

        const wrapper = ({ children }: { readonly children: ReactNode }) => (
            <QueryClientProvider client={client}>
                {children}
            </QueryClientProvider>
        );

        const { result } = renderHook(
            () => useLiveRun(1, workflow, ["run", 1], true),
            { wrapper }
        );

        expect(result.current.status).toBe("running");
        expect(result.current.live?.nodes).toStrictEqual([]);
        expect(result.current.connected).toBeFalsy();
    });

    it("folds stream events into state and invalidates on terminal events", async () => {
        const client = new QueryClient();
        const invalidate = vi.spyOn(client, "invalidateQueries");

        const wrapper = ({ children }: { readonly children: ReactNode }) => (
            <QueryClientProvider client={client}>
                {children}
            </QueryClientProvider>
        );

        const { result } = renderHook(
            () => useLiveRun(1, workflow, ["run", 1], true),
            { wrapper }
        );

        const [socket] = FakeSocket.instances;

        act(() => {
            socket?.emit("open");
            socket?.message(
                JSON.stringify({
                    type: "event",
                    event: {
                        attempt: 1,
                        createdAt: "2026-01-01T00:00:01.000Z",
                        data: null,
                        id: 2,
                        nodeKey: null,
                        type: "run-succeeded",
                    },
                })
            );
        });

        await waitFor(
            () => {
                expect(result.current.status).toBe("succeeded");
            },
            { timeout: 2000 }
        );
        expect(result.current.live?.events).toHaveLength(1);

        await waitFor(() => {
            expect(invalidate).toHaveBeenCalledWith({ queryKey: ["run", 1] });
        });

        act(() => {
            socket?.message(
                JSON.stringify({
                    type: "snapshot",
                    snapshot: {
                        nodes: [],
                        run: {
                            createdAt: "2026-01-01T00:00:00.000Z",
                            dagKey: "alpha",
                            error: null,
                            finishedAt: null,
                            id: 1,
                            input: null,
                            output: null,
                            revision: "updated",
                            startedAt: null,
                            status: "failed",
                            updatedAt: "2026-01-01T00:00:02.000Z",
                        },
                    },
                })
            );
        });

        await waitFor(() => {
            expect(result.current.status).toBe("failed");
        });
    });
});
