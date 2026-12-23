import { createAgent } from "@ui-sdk/react/agent";
import { beforeEach, describe, expect, it } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser/context";
import { render } from "vitest-browser-react";

import { setTheme } from "../lib/theme.ts";
import { ThemeToggle } from "./theme-toggle.tsx";

const agent = createAgent();

describe(ThemeToggle, () => {
    beforeEach(() => {
        setTheme("light");
    });

    it("keyboard toggles the dark theme", async () => {
        const screen = await render(<ThemeToggle />);

        const button = screen.getByRole("button", { name: "Dark theme" });

        await expect.element(button).toBeVisible();
        await expect.element(button).toBeInViewport();
        await expect.element(button).toHaveAttribute("aria-pressed", "false");

        button.element().focus();
        await expect.element(button).toHaveFocus();

        await userEvent.keyboard(" ");

        await expect.element(button).toHaveAttribute("aria-pressed", "true");
        expect(
            document.documentElement.classList.contains("dark")
        ).toBeTruthy();
    });

    it("an agent can find and change the dark theme", async () => {
        await render(<ThemeToggle />);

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

        await expect
            .element(page.getByRole("button", { name: "Dark theme" }))
            .toHaveAttribute("aria-pressed", "true");
        expect(
            document.documentElement.classList.contains("dark")
        ).toBeTruthy();
    });
});
