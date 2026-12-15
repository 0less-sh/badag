import { describe, expect, it } from "vite-plus/test";

import { assertDagKey, DAG_KEY_MAX_LENGTH, isDagKey } from "./keys";

describe("dag keys", () => {
    it("accepts letters, numbers, underscore, dot, and dash", () => {
        expect(isDagKey("extract_1.us-eu")).toBeTruthy();
        expect(isDagKey("ÉTL")).toBeTruthy();
    });

    it("rejects empty, spaced, and overlong keys", () => {
        expect(isDagKey("")).toBeFalsy();
        expect(isDagKey("has space")).toBeFalsy();
        expect(isDagKey("a".repeat(DAG_KEY_MAX_LENGTH + 1))).toBeFalsy();
        expect(() => assertDagKey("Node key", "bad/key")).toThrow(/Node key/u);
    });
});
