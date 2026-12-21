import { Toggle, ToggleIcon } from "@ui-sdk/react/toggle";

import { useTheme } from "../hooks/use-theme.ts";
import { setTheme } from "../lib/theme.ts";

export function ThemeToggle() {
    const theme = useTheme();
    const isDark = theme === "dark";

    return (
        <Toggle
            aria-label="Dark theme"
            className="size-9 text-slate-600 dark:text-slate-300"
            onPressedChange={(pressed) => {
                setTheme(pressed ? "dark" : "light");
            }}
            pressed={isDark}
            title={isDark ? "Switch to light theme" : "Switch to dark theme"}
        >
            <ToggleIcon>
                {isDark ? (
                    <svg
                        aria-hidden="true"
                        fill="none"
                        height="16"
                        stroke="currentColor"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="1.8"
                        viewBox="0 0 24 24"
                        width="16"
                    >
                        <circle cx="12" cy="12" r="4" />
                        <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
                    </svg>
                ) : (
                    <svg
                        aria-hidden="true"
                        fill="none"
                        height="16"
                        stroke="currentColor"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="1.8"
                        viewBox="0 0 24 24"
                        width="16"
                    >
                        <path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11Z" />
                    </svg>
                )}
            </ToggleIcon>
        </Toggle>
    );
}
