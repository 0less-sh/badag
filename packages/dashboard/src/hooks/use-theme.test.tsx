import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vite-plus/test";

import { setTheme } from "../lib/theme.ts";
import { useTheme } from "./use-theme.ts";

describe(useTheme, () => {
    beforeEach(() => {
        setTheme("light");
    });

    it("returns the current theme and updates after changes", () => {
        const { result } = renderHook(() => useTheme());

        expect(result.current).toBe("light");

        act(() => {
            setTheme("dark");
        });

        expect(result.current).toBe("dark");
    });
});
