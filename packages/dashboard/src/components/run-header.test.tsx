import { screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { renderWithRouter } from "../test/render.tsx";
import { RunHeader } from "./run-header.tsx";

describe(RunHeader, () => {
    it("shows a live pill and cancel action while running", async () => {
        renderWithRouter(
            <RunHeader
                connected
                dagKey="alpha"
                description="Alpha run"
                onCancel={() => Promise.resolve()}
                runId={4}
                status="running"
                streamEnabled
            />
        );

        const cancel = await screen.findByRole("button", {
            name: "Cancel run",
        });

        const dag = await screen.findByText("alpha");
        const live = await screen.findByText("Live");
        const run = await screen.findByText("Run #4");
        expect({
            cancel: cancel.textContent,
            dag: dag.textContent,
            live: live.textContent,
            run: run.textContent,
        }).toStrictEqual({
            cancel: "Cancel run",
            dag: "alpha",
            live: "Live",
            run: "Run #4",
        });
    });

    it("shows reconnecting and hides cancel after finishing", async () => {
        renderWithRouter(
            <RunHeader
                connected={false}
                dagKey="alpha"
                description={null}
                onCancel={() => Promise.resolve()}
                runId={4}
                status="succeeded"
                streamEnabled
            />
        );

        const reconnecting = await screen.findByText("Reconnecting...");
        expect({
            cancel: screen.queryByRole("button", { name: "Cancel run" }),
            reconnecting: reconnecting.textContent,
        }).toStrictEqual({
            cancel: null,
            reconnecting: "Reconnecting...",
        });
    });
});
