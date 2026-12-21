import type { WorkflowNode } from "@badag/runtime/contract";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { NodesTable } from "./nodes-table.tsx";

const node = (
    key: string,
    position: number,
    overrides: Partial<WorkflowNode> = {}
): WorkflowNode => ({
    attempt: 1,
    config: {},
    createdAt: new Date("2026-01-01T00:00:00Z"),
    error: null,
    finishedAt: null,
    key,
    output: { ok: true },
    position,
    reason: null,
    retries: 0,
    role: "compute",
    routes: [],
    startedAt: null,
    status: "succeeded",
    targeted: true,
    triggerRule: "all_success",
    type: "task",
    updatedAt: new Date("2026-01-01T00:00:00Z"),
    wakeAt: null,
    ...overrides,
});

describe(NodesTable, () => {
    it("orders nodes by position and shows error or reason", () => {
        render(
            <NodesTable
                nodes={[
                    node("second", 2, { error: "boom" }),
                    node("first", 1, { reason: "skipped" }),
                ]}
            />
        );

        const rows = screen.getAllByRole("row").slice(1);
        const [firstRow, secondRow] = rows;
        expect(rows).toHaveLength(2);
        expect(
            [firstRow, secondRow].map((row) => row?.textContent)
        ).toStrictEqual([
            expect.stringContaining("first"),
            expect.stringContaining("second"),
        ]);
        expect(
            within(firstRow ?? document.body).getByText("skipped")
        ).toBeTruthy();
        expect(
            within(secondRow ?? document.body).getByText("boom")
        ).toBeTruthy();
    });
});
