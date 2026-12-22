import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { renderWithRouter } from "../test/render.tsx";
import { AuthLoginView } from "./auth-login.tsx";

const jsonResponse = (
    body: Readonly<Record<string, unknown>>,
    status = 200
): Response => Response.json(body, { status });

describe(AuthLoginView, () => {
    const fetchMock = vi.fn<typeof fetch>();

    afterEach(() => {
        vi.unstubAllGlobals();
        fetchMock.mockReset();
    });

    it("requires email and password before signing in", async () => {
        vi.stubGlobal("fetch", fetchMock);
        const user = userEvent.setup();
        renderWithRouter(<AuthLoginView />);

        await user.click(
            await screen.findByRole("button", { name: "Sign in" })
        );

        await expect(
            screen.findByText("Enter your email address.")
        ).resolves.toBeTruthy();
        expect(screen.getByText("Enter your password.")).toBeTruthy();
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("surfaces invalid credentials", async () => {
        fetchMock.mockResolvedValue(
            jsonResponse({ message: "Invalid email or password" }, 401)
        );
        vi.stubGlobal("fetch", fetchMock);
        const user = userEvent.setup();
        renderWithRouter(<AuthLoginView />);

        await user.type(
            await screen.findByLabelText("Email"),
            "admin@example.com"
        );
        await user.type(screen.getByLabelText("Password"), "wrong-pass");
        await user.click(screen.getByRole("button", { name: "Sign in" }));

        await expect(screen.findByRole("alert")).resolves.toHaveProperty(
            "textContent",
            "Invalid email or password"
        );
    });

    it("signs in and refreshes the auth status", async () => {
        fetchMock
            .mockResolvedValueOnce(jsonResponse({ user: { id: "user-1" } }))
            .mockResolvedValueOnce(
                jsonResponse({
                    setupConfigured: true,
                    setupRequired: false,
                    user: {
                        email: "admin@example.com",
                        id: "user-1",
                        name: "admin",
                        role: "admin",
                    },
                })
            );
        vi.stubGlobal("fetch", fetchMock);
        const user = userEvent.setup();
        renderWithRouter(<AuthLoginView />);

        await user.type(
            await screen.findByLabelText("Email"),
            "admin@example.com"
        );
        await user.type(screen.getByLabelText("Password"), "password123");
        await user.click(screen.getByRole("button", { name: "Sign in" }));

        await waitFor(() => {
            expect(fetchMock).toHaveBeenCalledTimes(2);
        });

        expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/auth/sign-in/email");
        expect(fetchMock.mock.calls[1]?.[0]).toBe("/api/auth/status");
    });
});
