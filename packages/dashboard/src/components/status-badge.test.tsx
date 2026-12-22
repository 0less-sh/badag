import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { StatusBadge } from "./status-badge.tsx";

describe(StatusBadge, () => {
    it("renders each status with its tone", () => {
        const { rerender } = render(<StatusBadge status="running" />);
        expect(screen.getByText("running")).toBeTruthy();

        rerender(<StatusBadge status="failed" />);
        expect(screen.getByText("failed")).toBeTruthy();

        rerender(<StatusBadge status="succeeded" />);
        expect(screen.getByText("succeeded")).toBeTruthy();

        rerender(<StatusBadge status="pending" />);
        expect(screen.getByText("pending")).toBeTruthy();
    });
});
