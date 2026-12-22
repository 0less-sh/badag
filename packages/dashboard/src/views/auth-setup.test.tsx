import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { renderWithRouter } from "../test/render.tsx";
import { AuthSetupView } from "./auth-setup.tsx";

const jsonResponse = (
    body: Readonly<Record<string, unknown>>,
    status = 200
): Response => Response.json(body, { status });

const fillRequiredFields = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.type(await screen.findByLabelText("Setup key"), "setup-key");
    await user.type(screen.getByLabelText("Email"), "admin@example.com");
    await user.type(screen.getByLabelText("Password"), "password123");
};

describe(AuthSetupView, () => {
    const fetchMock = vi.fn<typeof fetch>();

    afterEach(() => {
        vi.unstubAllGlobals();
        fetchMock.mockReset();
    });

    it("shows validation errors before submitting", async () => {
        fetchMock.mockResolvedValue(jsonResponse({ user: {} }));
        vi.stubGlobal("fetch", fetchMock);
        const user = userEvent.setup();
        renderWithRouter(<AuthSetupView />);

        await user.click(
            await screen.findByRole("button", { name: "Complete setup" })
        );

        await expect(
            screen.findByText("Enter the setup key.")
        ).resolves.toBeTruthy();
        expect(screen.getByText("Enter your email address.")).toBeTruthy();
        expect(screen.getByText("Choose a password.")).toBeTruthy();
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("submits the setup form and clears the setup requirement", async () => {
        fetchMock.mockResolvedValue(
            jsonResponse(
                {
                    user: {
                        email: "admin@example.com",
                        id: "user-1",
                        name: "admin",
                        role: "admin",
                    },
                },
                201
            )
        );
        vi.stubGlobal("fetch", fetchMock);
        const user = userEvent.setup();
        renderWithRouter(<AuthSetupView />);

        await fillRequiredFields(user);
        await user.click(
            screen.getByRole("button", { name: "Complete setup" })
        );

        await waitFor(() => {
            expect(fetchMock).toHaveBeenCalledOnce();
        });

        const [path, init] = fetchMock.mock.calls[0] ?? [];

        expect(path).toBe("/api/auth/setup");
        expect(init?.method).toBe("POST");
        expect(JSON.parse(String(init?.body))).toStrictEqual({
            email: "admin@example.com",
            password: "password123",
            setupKey: "setup-key",
        });
    });

    it("shows a rejected setup key", async () => {
        fetchMock.mockResolvedValue(
            jsonResponse({ error: "Invalid setup key." }, 401)
        );
        vi.stubGlobal("fetch", fetchMock);
        const user = userEvent.setup();
        renderWithRouter(<AuthSetupView />);

        await fillRequiredFields(user);
        await user.click(
            screen.getByRole("button", { name: "Complete setup" })
        );

        await expect(screen.findByRole("alert")).resolves.toHaveProperty(
            "textContent",
            "Invalid setup key."
        );
    });
});
