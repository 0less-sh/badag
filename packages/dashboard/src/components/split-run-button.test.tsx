import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vite-plus/test";

import { SplitRunButton } from "./split-run-button.tsx";

describe(SplitRunButton, () => {
    it("runs immediately and opens scheduling from the menu", async () => {
        const runs: string[] = [];
        const schedules: string[] = [];
        const user = userEvent.setup();

        render(
            <SplitRunButton
                dagKey="alpha"
                onRun={() => {
                    runs.push("alpha");

                    return Promise.resolve();
                }}
                onSchedule={(cron) => {
                    schedules.push(cron);

                    return Promise.resolve();
                }}
            />
        );

        await user.click(screen.getByRole("button", { name: "Run alpha" }));
        expect(runs).toStrictEqual(["alpha"]);

        await user.click(
            screen.getByRole("button", { name: "Schedule alpha" })
        );
        await user.click(
            await screen.findByRole("menuitem", { name: "Schedule" })
        );

        await waitFor(() => {
            expect(screen.getByRole("dialog")).toBeTruthy();
        });

        await user.type(screen.getByLabelText("Cron expression"), "0 6 * * *");
        await user.click(
            screen.getByRole("button", { name: "Create schedule" })
        );

        await waitFor(() => {
            expect(schedules).toStrictEqual(["0 6 * * *"]);
        });
        expect(runs).toStrictEqual(["alpha"]);
    });
});
