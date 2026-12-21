import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import {
    EmptyState,
    ErrorBanner,
    PageHeader,
    Panel,
    PanelHeader,
    StatGrid,
} from "./ui.tsx";

describe("ui primitives", () => {
    it("renders panels, headers, empty states, and error banners", () => {
        render(
            <>
                <Panel>
                    <PanelHeader meta="3 DAGs" title="DAG catalog" />
                    <EmptyState>Nothing here</EmptyState>
                </Panel>
                <ErrorBanner message="Something failed" />
            </>
        );

        expect(
            screen.getByRole("heading", { name: "DAG catalog" })
        ).toBeTruthy();
        expect(screen.getByText("3 DAGs")).toBeTruthy();
        expect(screen.getByText("Nothing here")).toBeTruthy();
        expect(screen.getByRole("alert").textContent).toBe("Something failed");
    });

    it("renders page headers and stat grids", () => {
        render(
            <>
                <PageHeader description="Details" title="Runs" />
                <StatGrid
                    items={[
                        { label: "Nodes", value: 4 },
                        { label: "Duration", value: "2s" },
                    ]}
                />
            </>
        );

        expect(screen.getByRole("heading", { name: "Runs" })).toBeTruthy();
        expect(screen.getByText("Details")).toBeTruthy();
        expect(screen.getByText("Nodes")).toBeTruthy();
        expect(screen.getByText("4")).toBeTruthy();
        expect(screen.getByText("2s")).toBeTruthy();
    });

    it("renders nothing for a null error", () => {
        const { container } = render(<ErrorBanner message={null} />);

        expect(container.textContent).toBe("");
    });
});
