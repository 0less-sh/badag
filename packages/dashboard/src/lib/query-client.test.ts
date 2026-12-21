import { describe, expect, it } from "vite-plus/test";

import { RUNS_LIMIT } from "./constants.ts";
import { queryClient } from "./query-client.ts";

describe("query config", () => {
    it("uses the dashboard query defaults and shared list input", () => {
        expect(RUNS_LIMIT).toBe(50);
        expect(queryClient.getDefaultOptions().queries).toStrictEqual({
            refetchOnWindowFocus: false,
            retry: 1,
            staleTime: 5000,
        });
    });
});
