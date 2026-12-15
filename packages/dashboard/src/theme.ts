import { useSyncExternalStore } from "react";

export type Theme = "dark" | "light";

const STORAGE_KEY = "badag-theme";
const listeners = new Set<() => void>();

const readTheme = (): Theme =>
    document.documentElement.classList.contains("dark") ? "dark" : "light";

const applyTheme = (theme: Theme): void => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    document.documentElement.style.colorScheme = theme;
};

const notify = (): void => {
    for (const listener of listeners) {
        listener();
    }
};

export const setTheme = (theme: Theme): void => {
    applyTheme(theme);

    try {
        localStorage.setItem(STORAGE_KEY, theme);
    } catch {
        // Storage can be unavailable (private mode, blocked). The in-page theme still applies.
    }

    notify();
};

export const toggleTheme = (): void => {
    setTheme(readTheme() === "dark" ? "light" : "dark");
};

const subscribe = (listener: () => void): (() => void) => {
    listeners.add(listener);

    const handleStorage = (event: StorageEvent): void => {
        if (event.key !== STORAGE_KEY) {
            return;
        }

        const next = event.newValue === "dark" ? "dark" : "light";

        applyTheme(next);
        listener();
    };

    window.addEventListener("storage", handleStorage);

    return () => {
        listeners.delete(listener);
        window.removeEventListener("storage", handleStorage);
    };
};

export const useTheme = (): Theme =>
    useSyncExternalStore(subscribe, readTheme, () => "light");
