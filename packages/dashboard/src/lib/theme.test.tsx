import { describe, expect, it, vi } from "vite-plus/test";

import { THEME_STORAGE_KEY } from "./constants.ts";
import { readTheme, setTheme, subscribeTheme, toggleTheme } from "./theme.ts";

describe("theme", () => {
    it("sets and persists the theme", () => {
        setTheme("light");
        expect(readTheme()).toBe("light");
        expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("light");
    });

    it("toggles to dark", () => {
        setTheme("light");
        toggleTheme();
        expect({
            dark: document.documentElement.classList.contains("dark"),
            stored: localStorage.getItem(THEME_STORAGE_KEY),
            theme: readTheme(),
        }).toStrictEqual({ dark: true, stored: "dark", theme: "dark" });
    });

    it("toggles back to light", () => {
        setTheme("light");
        toggleTheme();
        toggleTheme();
        expect(readTheme()).toBe("light");
    });

    it("notifies subscribers and reacts to storage events", () => {
        const listener = vi.fn<() => void>();
        const unsubscribe = subscribeTheme(listener);

        setTheme("dark");
        expect(listener).toHaveBeenCalledOnce();

        window.dispatchEvent(
            new StorageEvent("storage", {
                key: THEME_STORAGE_KEY,
                newValue: "dark",
            })
        );
        expect({
            calls: listener.mock.calls.length,
            theme: readTheme(),
        }).toStrictEqual({
            calls: 2,
            theme: "dark",
        });

        unsubscribe();
        setTheme("light");
        expect(listener).toHaveBeenCalledTimes(2);
    });
});
