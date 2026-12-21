import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { RunNodesPanel } from "./run-nodes-panel.tsx";

describe(RunNodesPanel, () => {
    it("shows an empty state without nodes and a table with nodes", () => {
        const { rerender } = render(<RunNodesPanel nodes={[]} />);
        expect(screen.getByText("No node state recorded yet.")).toBeTruthy();

        rerender(
            <RunNodesPanel
                nodes={[
                    {
                        attempt: 1,
                        config: {},
                        createdAt: new Date(),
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
                        status: "running",
                        targeted: true,
                        triggerRule: "all_success",
                        type: "task",
                        updatedAt: new Date(),
                        wakeAt: null,
                    },
                ]}
            />
        );

        expect(screen.getByText("extract")).toBeTruthy();
        expect(screen.getByText("1 node")).toBeTruthy();
    });
});
