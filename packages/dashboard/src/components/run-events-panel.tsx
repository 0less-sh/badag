import type { WorkflowEvent } from "@badag/runtime/contract";
import {
    SegmentedControl,
    SegmentedControlIndicator,
    SegmentedControlItem,
} from "@ui-sdk/react/segmented-control";
import { useMemo, useState } from "react";

import { eventText, formatTime } from "../lib/format.ts";
import {
    EVENT_ORDER_OPTIONS,
    TABLE_BODY_CLASS,
    TABLE_CLASS,
    TABLE_MIN_WIDTH_CLASS,
    TABLE_ROW_CLASS,
    TABLE_TD_CLASS,
    TABLE_TH_CLASS,
    TABLE_WRAPPER_CLASS,
} from "./constants.ts";
import type { EventOrder } from "./constants.ts";
import { EmptyState, Panel, PanelHeader } from "./ui.tsx";

export function RunEventsPanel({
    events,
}: {
    readonly events: readonly WorkflowEvent[];
}) {
    const [order, setOrder] = useState<EventOrder>("latest");

    const orderedEvents = useMemo(
        () =>
            events.toSorted((left, right) =>
                order === "latest" ? right.id - left.id : left.id - right.id
            ),
        [events, order]
    );

    return (
        <Panel>
            <PanelHeader
                action={
                    <SegmentedControl
                        aria-label="Event log order"
                        onValueChange={(next) => {
                            if (next === "latest" || next === "oldest") {
                                setOrder(next);
                            }
                        }}
                        value={order}
                    >
                        <SegmentedControlIndicator />
                        {EVENT_ORDER_OPTIONS.map((option) => (
                            <SegmentedControlItem
                                key={option.value}
                                value={option.value}
                            >
                                {option.label}
                            </SegmentedControlItem>
                        ))}
                    </SegmentedControl>
                }
                meta={`${events.length} ${events.length === 1 ? "event" : "events"}`}
                title="Event log"
            />
            {events.length === 0 ? (
                <EmptyState>No events recorded yet.</EmptyState>
            ) : (
                <div className={TABLE_WRAPPER_CLASS}>
                    <table
                        className={`${TABLE_CLASS} ${TABLE_MIN_WIDTH_CLASS}`}
                    >
                        <thead>
                            <tr>
                                <th className={`${TABLE_TH_CLASS} w-[180px]`}>
                                    Time
                                </th>
                                <th className={`${TABLE_TH_CLASS} w-[170px]`}>
                                    Event
                                </th>
                                <th className={`${TABLE_TH_CLASS} w-[150px]`}>
                                    Node
                                </th>
                                <th className={TABLE_TH_CLASS}>Detail</th>
                            </tr>
                        </thead>
                        <tbody className={TABLE_BODY_CLASS}>
                            {orderedEvents.map((event) => (
                                <tr className={TABLE_ROW_CLASS} key={event.id}>
                                    <td
                                        className={`${TABLE_TD_CLASS} text-muted-ink font-mono text-[11px] whitespace-nowrap tabular-nums`}
                                    >
                                        {formatTime(event.createdAt)}
                                    </td>
                                    <td className={TABLE_TD_CLASS}>
                                        <code className="text-ink font-mono text-[11px]">
                                            {event.type}
                                        </code>
                                    </td>
                                    <td
                                        className={`${TABLE_TD_CLASS} text-muted-ink font-mono text-[11px]`}
                                    >
                                        {event.nodeKey ?? "run"}
                                    </td>
                                    <td
                                        className={`${TABLE_TD_CLASS} text-muted-ink text-[12px] break-words`}
                                    >
                                        {eventText(event)}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </Panel>
    );
}
