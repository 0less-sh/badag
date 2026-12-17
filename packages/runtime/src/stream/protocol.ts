/**
 * The run event stream protocol.
 *
 * One WebSocket per run. On connect the server sends a `snapshot` frame with
 * the run and its nodes, replays every persisted event as an `event` frame,
 * then pushes each new event as it is written. `workflow_events` stays the
 * durable record; the socket is a live view of it, so a client that misses
 * frames can always reconcile through `runs.get`.
 */

import { API_PREFIX } from "../constants.ts";
import type {
    WorkflowEventRow,
    WorkflowNodeRow,
    WorkflowRunRow,
} from "../runtime/types.ts";

/**
 * A row as it appears after `JSON.stringify`.
 *
 * `Date` becomes an ISO string; everything else is already JSON. Declaring the
 * frames this way keeps the type honest instead of promising a `Date` the
 * client never receives.
 */
export type OnTheWire<Value> = Value extends Date
    ? string
    : Value extends readonly (infer Item)[]
      ? readonly OnTheWire<Item>[]
      : Value extends object
        ? { readonly [Key in keyof Value]: OnTheWire<Value[Key]> }
        : Value;

export interface StreamSnapshot {
    readonly nodes: readonly OnTheWire<WorkflowNodeRow>[];
    readonly run: OnTheWire<WorkflowRunRow>;
}

export type RunStreamMessage =
    | { readonly type: "event"; readonly event: OnTheWire<WorkflowEventRow> }
    | { readonly type: "pong" }
    | { readonly type: "snapshot"; readonly snapshot: StreamSnapshot };

/**
 * Frame builders stringify rows directly and return the encoded frame.
 *
 * They deliberately do not build a `RunStreamMessage` first: the wire type
 * exists for clients, and encoding once at the source lets a broadcast hand the
 * same string to every socket.
 */
export const eventFrame = (event: WorkflowEventRow): string =>
    `{"type":"event","event":${JSON.stringify(event)}}`;

export const snapshotFrame = (snapshot: {
    readonly nodes: readonly WorkflowNodeRow[];
    readonly run: WorkflowRunRow;
}): string =>
    `{"type":"snapshot","snapshot":${JSON.stringify({
        nodes: snapshot.nodes,
        run: snapshot.run,
    })}}`;

export const PONG_FRAME = '{"type":"pong"}';

const RUN_EVENTS_PATH = new RegExp(`^${API_PREFIX}/runs/(\\d+)/events$`, "u");

/** The run a `/api/runs/{id}/events` upgrade targets. */
export const runIdFromEventsPath = (pathname: string): number | undefined => {
    const id = RUN_EVENTS_PATH.exec(pathname)?.[1];

    return id === undefined ? undefined : Number(id);
};
