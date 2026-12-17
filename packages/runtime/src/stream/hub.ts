/**
 * Hibernatable WebSocket fan-out for one run.
 *
 * Sockets live in Durable Object storage metadata rather than in memory, so the
 * object can hibernate between events while subscribers stay connected. Every
 * accepted socket is tagged, and a broadcast only walks this run's tag: the
 * object holds one run, but the tag keeps the code honest if that changes.
 */

import type { OrchestratorContext } from "../runtime/namespace.ts";
import { getSnapshot } from "../runtime/runtime.ts";
import type { WorkflowEventRow } from "../runtime/types.ts";
import {
    eventFrame,
    PONG_FRAME,
    runIdFromEventsPath,
    snapshotFrame,
} from "./protocol.ts";

/** Tags a socket as subscribed to this run's event stream. */
export const RUN_EVENT_TAG = "run-events";

const socketPair = () => {
    const pair = new WebSocketPair();

    return { client: pair[0], server: pair[1] };
};

/**
 * Upgrade one request into a run event stream.
 *
 * The socket is accepted before the history is read, and both happen under the
 * object's exclusive lock. Publishes are serialized by that same lock, so every
 * event lands exactly once: either in the replay, or live after it. Accepting
 * first and reading second would leave a window where an event is neither.
 */
export const acceptRunEvents = async (
    ctx: OrchestratorContext,
    request: Request
): Promise<Response> => {
    const runId = runIdFromEventsPath(new URL(request.url).pathname);

    if (runId === undefined) {
        return new Response("Not an event stream path", { status: 400 });
    }

    const { client, server } = socketPair();

    const found = await ctx.vars.exclusive(async () => {
        const snapshot = await getSnapshot(ctx.vars.db);

        if (snapshot === null || snapshot.run.id !== runId) {
            return false;
        }

        ctx.ctx.acceptWebSocket(server, [RUN_EVENT_TAG]);

        server.send(
            snapshotFrame({ nodes: snapshot.nodes, run: snapshot.run })
        );

        for (const event of snapshot.events) {
            server.send(eventFrame(event));
        }

        return true;
    });

    if (!found) {
        return new Response("Run not found", { status: 404 });
    }

    return new Response(null, { status: 101, webSocket: client });
};

/**
 * Push one persisted event to every subscriber.
 *
 * A failed send closes that socket: the client reconnects and replays from the
 * durable log, so dropping the frame is correct and retrying it in place is
 * not.
 */
export const publishEvent = (
    ctx: OrchestratorContext,
    event: WorkflowEventRow
): void => {
    const sockets = ctx.ctx.getWebSockets(RUN_EVENT_TAG);

    if (sockets.length === 0) {
        return;
    }

    const frame = eventFrame(event);

    for (const socket of sockets) {
        try {
            socket.send(frame);
        } catch {
            socket.close(1011, "send failed");
        }
    }
};

/** Reply to a client heartbeat; the socket is otherwise read-only. */
export const handleSocketMessage = (socket: WebSocket): void => {
    try {
        socket.send(PONG_FRAME);
    } catch {
        socket.close(1011, "send failed");
    }
};
