import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createAgent } from "@ui-sdk/react/agent";
import { beforeEach, describe, expect, it } from "vite-plus/test";

import { setTheme } from "../lib/theme.ts";
import { ThemeToggle } from "./theme-toggle.tsx";

const agent = createAgent();

describe(ThemeToggle, () => {
    beforeEach(() => {
        setTheme("light");
    });

    it("keyboard toggles the dark theme", async () => {
        render(<ThemeToggle />);

        const button = screen.getByRole("button", { name: "Dark theme" });
        expect(button.getAttribute("aria-pressed")).toBe("false");

        const user = userEvent.setup();
        button.focus();
        await user.keyboard(" ");

        expect(button.getAttribute("aria-pressed")).toBe("true");
        expect(
            document.documentElement.classList.contains("dark")
        ).toBeTruthy();
    });

    it("an agent can find and change the dark theme", async () => {
        render(<ThemeToggle />);

        const components = agent
            .snapshot()
            .filter((entry) => !entry.offPage && entry.component !== "more");

        for (const entry of components) {
            expect(entry.label).toBeTruthy();
        }

        const themeToggle = components.find(
            (entry) => entry.label === "Dark theme"
        );

        expect(themeToggle?.actions).toContain("setPressed");

        const result = await agent.act({
            steps: [{ ref: "Dark theme", action: "setPressed", args: [true] }],
        });

        expect(result.ok).toBeTruthy();

        expect(
            screen
                .getByRole("button", { name: "Dark theme" })
                .getAttribute("aria-pressed")
        ).toBe("true");
        expect(
            document.documentElement.classList.contains("dark")
        ).toBeTruthy();
    });
});
