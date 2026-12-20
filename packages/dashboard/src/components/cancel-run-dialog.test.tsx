import { render, screen, waitFor } from "@testing-library/react";
import { createAgent } from "@ui-sdk/react/agent";
import { beforeEach, describe, expect, it } from "vite-plus/test";

import { CancelRunDialog } from "./cancel-run-dialog.tsx";

let approve = false;
const agent = createAgent({ allow: (step) => !step.confirm || approve });

describe(CancelRunDialog, () => {
    beforeEach(() => {
        approve = false;
    });

    it("cancelling a run asks for a person first", async () => {
        let cancels = 0;

        const onCancel = () => {
            cancels += 1;

            return Promise.resolve();
        };

        render(<CancelRunDialog onCancel={onCancel} runId={42} />);

        const components = agent
            .snapshot()
            .filter((entry) => !entry.offPage && entry.component !== "more");

        for (const entry of components) {
            expect(entry.label).toBeTruthy();
        }

        expect(components.map((entry) => entry.label)).toContain("Cancel run");

        const refused = await agent.act({
            steps: [
                {
                    ref: "Cancel run",
                    action: "press",
                    args: ["Cancel run now"],
                },
            ],
        });

        expect(refused.ok).toBeFalsy();
        expect(cancels).toBe(0);
    });

    it("the confirmed cancel action runs and closes the dialog", async () => {
        let cancels = 0;

        const onCancel = () => {
            cancels += 1;

            return Promise.resolve();
        };

        approve = true;
        render(<CancelRunDialog onCancel={onCancel} runId={42} />);

        const components = agent
            .snapshot()
            .filter((entry) => !entry.offPage && entry.component !== "more");

        for (const entry of components) {
            expect(entry.label).toBeTruthy();
        }

        expect(components.map((entry) => entry.label)).toContain("Cancel run");

        const result = await agent.act({
            steps: [
                {
                    ref: "Cancel run",
                    action: "press",
                    args: ["Cancel run now"],
                },
            ],
        });

        expect(result.ok).toBeTruthy();
        await waitFor(() => {
            expect(cancels).toBe(1);
        });
        expect(screen.queryByRole("alertdialog")).toBeNull();
    });
});
