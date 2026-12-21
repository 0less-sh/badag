import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createAgent } from "@ui-sdk/react/agent";
import { describe, expect, it } from "vite-plus/test";

import { ScheduleRunDialog } from "./schedule-run-dialog.tsx";

const agent = createAgent();

const openDialog = async () => {
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Schedule alpha" }));

    return user;
};

const setValues = async (cron: string) => {
    const result = await agent.act({
        steps: [{ ref: "Cron expression", action: "setValue", args: [cron] }],
    });

    if (!result.ok) {
        throw new Error(
            result.error?.message ?? "Could not enter the cron expression"
        );
    }
};

describe(ScheduleRunDialog, () => {
    it("an agent can enter a cron expression and create the schedule", async () => {
        const submissions: { cron: string; timezone: string }[] = [];
        render(
            <ScheduleRunDialog
                dagKey="alpha"
                onSchedule={(cron, timezone) => {
                    submissions.push({ cron, timezone });

                    return Promise.resolve();
                }}
            />
        );

        const opened = await agent.act({
            steps: [{ ref: "Schedule alpha", action: "press" }],
        });

        if (!opened.ok) {
            throw new Error(
                opened.error?.message ?? "Could not open the dialog"
            );
        }

        const labels = agent
            .snapshot()
            .filter((entry) => !entry.offPage && entry.component !== "more")
            .map((entry) => entry.label);

        for (const label of [
            "Cron expression",
            "Timezone",
            "Create schedule",
        ]) {
            expect(labels).toContain(label);
        }

        await setValues("0 6 * * *");

        const result = await agent.act({
            steps: [
                {
                    ref: "Schedule alpha",
                    action: "press",
                    args: ["Create schedule"],
                },
            ],
        });

        if (!result.ok) {
            throw new Error(
                result.error?.message ?? "Could not create the schedule"
            );
        }

        await waitFor(() => {
            expect(submissions).toHaveLength(1);
        });
        expect(submissions[0]?.cron).toBe("0 6 * * *");
        expect(submissions[0]?.timezone).toBeTruthy();
        expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("rejects an empty cron expression without calling the schedule action", async () => {
        let submissions = 0;
        render(
            <ScheduleRunDialog
                dagKey="alpha"
                onSchedule={() => {
                    submissions += 1;

                    return Promise.resolve();
                }}
            />
        );

        const user = await openDialog();
        await user.click(
            screen.getByRole("button", { name: "Create schedule" })
        );
        await expect(
            screen.findByText("Enter a cron expression.")
        ).resolves.toBeTruthy();
        expect(submissions).toBe(0);
        expect(screen.getByRole("dialog")).toBeTruthy();
    });

    it("rejects an invalid cron expression before calling the schedule action", async () => {
        let submissions = 0;
        render(
            <ScheduleRunDialog
                dagKey="alpha"
                onSchedule={() => {
                    submissions += 1;

                    return Promise.resolve();
                }}
            />
        );

        const user = await openDialog();
        await setValues("0 6 * * * *");
        await user.click(
            screen.getByRole("button", { name: "Create schedule" })
        );

        await expect(
            screen.findByText("Enter a valid cron expression.")
        ).resolves.toBeTruthy();
        expect(submissions).toBe(0);
        expect(screen.getByRole("dialog")).toBeTruthy();
    });

    it("keeps a failed submission open", async () => {
        render(
            <ScheduleRunDialog
                dagKey="alpha"
                onSchedule={() =>
                    Promise.reject(new Error("Invalid cron expression"))
                }
            />
        );

        const user = await openDialog();
        await setValues("0 6 * * *");
        await user.click(
            screen.getByRole("button", { name: "Create schedule" })
        );

        await expect(
            screen.findByText("Invalid cron expression")
        ).resolves.toBeTruthy();
        expect(screen.getByRole("dialog")).toBeTruthy();
    });
});
