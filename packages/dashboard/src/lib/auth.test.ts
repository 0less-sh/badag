import type { AuthStatus } from "@badag/runtime";
import { describe, expect, it } from "vite-plus/test";

import { emailInputError, resolveAuthRedirect } from "./auth.ts";

const user = {
    email: "admin@example.com",
    id: "user-1",
    name: "Admin",
    role: "admin",
} as const;

const status = (overrides: Partial<AuthStatus> = {}): AuthStatus => ({
    setupConfigured: true,
    setupRequired: false,
    user: null,
    ...overrides,
});

describe(resolveAuthRedirect, () => {
    it("funnels every route to setup until an account exists", () => {
        const fresh = status({ setupRequired: true });

        expect(resolveAuthRedirect(fresh, "/")).toBe("/auth/setup");
        expect(resolveAuthRedirect(fresh, "/auth/login")).toBe("/auth/setup");
        expect(resolveAuthRedirect(fresh, "/auth/setup")).toBeNull();
    });

    it("sends signed-out visitors to login", () => {
        const signedOut = status({ setupRequired: false, user: null });

        expect(resolveAuthRedirect(signedOut, "/")).toBe("/auth/login");
        expect(resolveAuthRedirect(signedOut, "/runs/4")).toBe("/auth/login");
        expect(resolveAuthRedirect(signedOut, "/auth/setup")).toBe(
            "/auth/login"
        );
        expect(resolveAuthRedirect(signedOut, "/auth/login")).toBeNull();
    });

    it("keeps signed-in users out of auth pages", () => {
        const signedIn = status({ setupRequired: false, user });

        expect(resolveAuthRedirect(signedIn, "/")).toBeNull();
        expect(resolveAuthRedirect(signedIn, "/runs/4")).toBeNull();
        expect(resolveAuthRedirect(signedIn, "/auth/login")).toBe("/");
        expect(resolveAuthRedirect(signedIn, "/auth/setup")).toBe("/");
    });
});

describe(emailInputError, () => {
    it("requires a plausible email address", () => {
        expect(emailInputError("")).toBe("Enter your email address.");
        expect(emailInputError("not-an-email")).toBe(
            "Enter a valid email address."
        );
        expect(emailInputError("admin@example.com")).toBeNull();
    });
});
