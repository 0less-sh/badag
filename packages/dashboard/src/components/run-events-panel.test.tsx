import type { WorkflowEvent } from "@badag/runtime/contract";
import { render, screen, within } from "@testing-library/react";
import { createAgent } from "@ui-sdk/react/agent";
import { describe, expect, it } from "vite-plus/test";

import { RunEventsPanel } from "./run-events-panel.tsx";

const agent = createAgent();

const events: readonly WorkflowEvent[] = [
    {
        attempt: 1,
        createdAt: new Date("2026-01-01T00:00:01Z"),
        data: { message: "first event" },
        id: 1,
        nodeKey: "extract",
        type: "node-log",
    },
    {
        attempt: 1,
        createdAt: new Date("2026-01-01T00:00:02Z"),
        data: { message: "second event" },
        id: 2,
        nodeKey: "extract",
        type: "node-log",
    },
];

describe(RunEventsPanel, () => {
    it("the event log order is named and an agent can change it", async () => {
        render(<RunEventsPanel events={events} />);

        const components = agent
            .snapshot()
            .filter((entry) => !entry.offPage && entry.component !== "more");

        for (const entry of components) {
            expect(entry.label).toBeTruthy();
        }

        expect(components.map((entry) => entry.label)).toContain(
            "Event log order"
        );
        expect(
            screen
                .getAllByRole("row")
                .slice(1)
                .map((row) => within(row).getAllByRole("cell")[3]?.textContent)
        ).toStrictEqual(["second event", "first event"]);

        const result = await agent.act({
            steps: [
                {
                    ref: "Event log order",
                    action: "setValue",
                    args: ["Oldest first"],
                },
            ],
        });

        expect(result.ok).toBeTruthy();
        expect(
            screen
                .getAllByRole("row")
                .slice(1)
                .map((row) => within(row).getAllByRole("cell")[3]?.textContent)
        ).toStrictEqual(["first event", "second event"]);
    });
});
