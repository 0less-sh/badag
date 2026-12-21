import type { DagRunRecord } from "@badag/runtime/contract";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vite-plus/test";

import { renderWithRouter } from "../test/render.tsx";
import { RunsTable } from "./runs-table.tsx";

const run = (id: number, startedAt: Date): DagRunRecord => ({
    createdAt: startedAt,
    dagId: 1,
    dagKey: "alpha",
    depth: 0,
    description: "Alpha",
    error: null,
    finishedAt: new Date(startedAt.getTime() + 5000),
    id,
    input: null,
    output: null,
    parentDagRunId: null,
    parentTaskKey: null,
    revisionId: 1,
    runKey: null,
    startedAt,
    status: "succeeded",
    triggerType: "manual",
    updatedAt: startedAt,
});

describe(RunsTable, () => {
    it("renders runs and sorts by the started header", async () => {
        const user = userEvent.setup();
        renderWithRouter(
            <RunsTable
                runs={[
                    run(2, new Date("2026-01-02T00:00:00Z")),
                    run(1, new Date("2026-01-01T00:00:00Z")),
                ]}
            />
        );

        const first = await screen.findByText("#1");
        const second = await screen.findByText("#2");
        expect({
            first: first.textContent,
            second: second.textContent,
        }).toStrictEqual({ first: "#1", second: "#2" });

        await user.click(screen.getByRole("button", { name: "Started" }));
        await user.click(screen.getByRole("button", { name: "Started" }));

        const rows = screen.getAllByRole("row").slice(1);
        expect(
            rows.map((row) => row.textContent?.includes("#1"))
        ).toStrictEqual([true, false]);

        const startedHeader = screen
            .getAllByRole("columnheader")
            .find((header) => header.textContent?.includes("Started"));

        expect(startedHeader?.getAttribute("aria-sort")).toBe("ascending");
    });
});
