import { act, renderHook } from "@testing-library/react";
import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from "vite-plus/test";

import { useRunStream } from "./use-run-stream.ts";
import type { RunStreamHandlers } from "./use-run-stream.ts";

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

describe(useRunStream, () => {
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

    it("does not connect when runId is null", () => {
        renderHook(() =>
            useRunStream(null, {
                onEvent: () => {},
                onSnapshot: () => {},
            })
        );

        expect(FakeSocket.instances).toHaveLength(0);
    });

    it("connects, parses frames, and reports connection state", () => {
        const onEvent = vi.fn<RunStreamHandlers["onEvent"]>();
        const onSnapshot = vi.fn<RunStreamHandlers["onSnapshot"]>();

        const { result } = renderHook(() =>
            useRunStream(7, { onEvent, onSnapshot })
        );

        const [socket] = FakeSocket.instances;
        expect({
            connected: result.current,
            url: socket?.url,
        }).toStrictEqual({
            connected: false,
            url: expect.stringMatching(/^wss?:\/\/.*\/api\/runs\/7\/events$/u),
        });

        act(() => {
            socket?.emit("open");
        });
        expect(result.current).toBeTruthy();

        act(() => {
            socket?.message(JSON.stringify({ type: "pong" }));
            socket?.message(
                JSON.stringify({
                    type: "event",
                    event: {
                        attempt: 1,
                        createdAt: "2026-01-01T00:00:00.000Z",
                        data: null,
                        id: 1,
                        nodeKey: "a",
                        type: "node-started",
                    },
                })
            );
            socket?.message(
                JSON.stringify({
                    type: "snapshot",
                    snapshot: {
                        nodes: [],
                        run: {
                            createdAt: "2026-01-01T00:00:00.000Z",
                            dagKey: "a",
                            error: null,
                            finishedAt: null,
                            id: 1,
                            input: null,
                            output: null,
                            revision: "r",
                            startedAt: null,
                            status: "running",
                            updatedAt: "2026-01-01T00:00:00.000Z",
                        },
                    },
                })
            );
            socket?.message("not json");
            socket?.message(JSON.stringify({ type: "unknown" }));
        });

        const calls = {
            events: onEvent.mock.calls.length,
            snapshots: onSnapshot.mock.calls.length,
        };

        expect(calls).toStrictEqual({ events: 1, snapshots: 1 });
    });

    it("reconnects after a close with delayed backoff", () => {
        vi.useFakeTimers();
        renderHook(() =>
            useRunStream(3, {
                onEvent: () => {},
                onSnapshot: () => {},
            })
        );

        const [socket] = FakeSocket.instances;

        act(() => {
            socket?.emit("close");
        });

        expect(FakeSocket.instances).toHaveLength(1);
        act(() => {
            vi.advanceTimersByTime(1000);
        });
        expect(FakeSocket.instances).toHaveLength(2);
    });

    it("closes the socket on unmount", () => {
        const { unmount } = renderHook(() =>
            useRunStream(4, {
                onEvent: () => {},
                onSnapshot: () => {},
            })
        );

        unmount();
        expect(FakeSocket.instances[0]?.closed).toBeTruthy();
    });
});
