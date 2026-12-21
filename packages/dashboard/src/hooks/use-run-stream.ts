import type {
    RunStreamMessage,
    StreamSnapshot,
} from "@badag/runtime/stream/protocol";
import { useEffect, useRef, useState } from "react";

import {
    STREAM_RECONNECT_BASE_MS,
    STREAM_RECONNECT_MAX_MS,
} from "../lib/constants.ts";
import type { RunStreamEvent } from "../lib/stream-wire.ts";

export interface RunStreamHandlers {
    readonly onEvent: (event: RunStreamEvent) => void;
    readonly onSnapshot: (snapshot: StreamSnapshot) => void;
}

// oxlint-disable anti-slop/no-unknown-parameters, anti-slop/no-runtime-typeof -- WebSocket frames are an untrusted boundary; parsed once here.
const parseFrame = (raw: unknown): RunStreamMessage | null => {
    if (typeof raw !== "string") {
        return null;
    }

    try {
        const parsed: unknown = JSON.parse(raw);

        if (
            typeof parsed !== "object" ||
            parsed === null ||
            !("type" in parsed)
        ) {
            return null;
        }

        if (parsed.type === "pong") {
            return { type: "pong" };
        }

        if (
            (parsed.type === "snapshot" && "snapshot" in parsed) ||
            (parsed.type === "event" && "event" in parsed)
        ) {
            // SAFETY: the runtime stream protocol is the producer of this frame.
            return parsed as RunStreamMessage;
        }
    } catch {
        return null;
    }

    return null;
};

/**
 * Subscribe to one run's event stream.
 *
 * The runtime sends a snapshot first and then replays and streams events, so a
 * reconnect converges without client-side cursor bookkeeping. Pass `null` to
 * disconnect (for example once the run is terminal).
 */
export const useRunStream = (
    runId: number | null,
    handlers: RunStreamHandlers
): boolean => {
    const [connected, setConnected] = useState(false);
    const handlersRef = useRef(handlers);

    useEffect(() => {
        handlersRef.current = handlers;
    }, [handlers]);

    useEffect(() => {
        if (runId === null) {
            setConnected(false);

            return;
        }

        let disposed = false;
        let socket: WebSocket | null = null;
        let reconnectTimer: number | undefined;
        let attempt = 0;

        const connect = (): void => {
            if (disposed) {
                return;
            }

            const protocol =
                window.location.protocol === "https:" ? "wss" : "ws";

            const next = new WebSocket(
                `${protocol}://${window.location.host}/api/runs/${runId}/events`
            );

            socket = next;

            next.addEventListener("open", () => {
                if (disposed) {
                    next.close();

                    return;
                }

                attempt = 0;
                setConnected(true);
            });

            next.addEventListener("message", (event) => {
                const message = parseFrame(event.data);

                if (message === null) {
                    return;
                }

                if (message.type === "snapshot") {
                    handlersRef.current.onSnapshot(message.snapshot);
                } else if (message.type === "event") {
                    handlersRef.current.onEvent(message.event);
                }
            });

            next.addEventListener("close", () => {
                if (disposed) {
                    return;
                }

                setConnected(false);

                const delay = Math.min(
                    STREAM_RECONNECT_BASE_MS * 2 ** attempt,
                    STREAM_RECONNECT_MAX_MS
                );

                attempt += 1;
                reconnectTimer = window.setTimeout(connect, delay);
            });

            next.addEventListener("error", () => {
                next.close();
            });
        };

        connect();

        return () => {
            disposed = true;
            setConnected(false);

            if (reconnectTimer !== undefined) {
                window.clearTimeout(reconnectTimer);
            }

            socket?.close();
        };
    }, [runId]);

    return connected;
};
