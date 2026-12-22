// oxlint-disable anti-slop/no-unknown-parameters, anti-slop/no-runtime-typeof -- auth API responses are untrusted at this boundary and parsed for display only.

import type { AuthStatus, AuthUser } from "@badag/runtime";

export const AUTH_STATUS_QUERY_KEY = ["auth", "status"] as const;

const AUTH_STATUS_STALE_MS = 30_000;

export const emailInputError = (value: string): string | null => {
    const trimmed = value.trim();

    if (trimmed.length === 0) {
        return "Enter your email address.";
    }

    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(trimmed)
        ? null
        : "Enter a valid email address.";
};

const messageFromBody = (body: unknown): string | null => {
    if (typeof body !== "object" || body === null) {
        return null;
    }

    if ("message" in body && typeof body.message === "string" && body.message) {
        return body.message;
    }

    if ("error" in body && typeof body.error === "string" && body.error) {
        return body.error;
    }

    return null;
};

const readError = async (response: Response): Promise<string> => {
    try {
        const message = messageFromBody(await response.json());

        if (message !== null) {
            return message;
        }
    } catch {
        // Fall through to the status text when the body is not JSON.
    }

    return (
        response.statusText || `Request failed with status ${response.status}`
    );
};

const postJson = async (path: string, body: unknown): Promise<Response> =>
    await fetch(path, {
        body: JSON.stringify(body),
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        method: "POST",
    });

export const fetchAuthStatus = async (): Promise<AuthStatus> => {
    const response = await fetch("/api/auth/status", {
        credentials: "same-origin",
        headers: { accept: "application/json" },
    });

    if (!response.ok) {
        throw new Error(await readError(response));
    }

    // SAFETY: the runtime's `/api/auth/status` response implements AuthStatus.
    return (await response.json()) as AuthStatus;
};

export const authStatusQueryOptions = () => ({
    queryFn: fetchAuthStatus,
    queryKey: AUTH_STATUS_QUERY_KEY,
    retry: false,
    staleTime: AUTH_STATUS_STALE_MS,
});

export interface SetupAccountInput {
    readonly email: string;
    readonly password: string;
    readonly setupKey: string;
}

export const setupAccount = async ({
    email,
    password,
    setupKey,
}: SetupAccountInput): Promise<AuthUser> => {
    const response = await postJson("/api/auth/setup", {
        email,
        password,
        setupKey,
    });

    if (!response.ok) {
        throw new Error(await readError(response));
    }

    // SAFETY: the runtime's setup response carries the created AuthUser.
    const body = (await response.json()) as { readonly user: AuthUser };

    return body.user;
};

export const signInAccount = async (input: {
    readonly email: string;
    readonly password: string;
}): Promise<void> => {
    const response = await postJson("/api/auth/sign-in/email", input);

    if (!response.ok) {
        throw new Error(await readError(response));
    }
};

export const signOutAccount = async (): Promise<void> => {
    const response = await postJson("/api/auth/sign-out", {});

    if (!response.ok) {
        throw new Error(await readError(response));
    }
};

/**
 * Where a route must redirect given the auth status, or `null` when it may
 * render. Setup funnels every route until an account exists; logged-in users
 * never see the auth pages.
 */
export type AuthRedirectTarget = "/" | "/auth/login" | "/auth/setup";

export const resolveAuthRedirect = (
    status: AuthStatus,
    pathname: string
): AuthRedirectTarget | null => {
    const onSetup = pathname === "/auth/setup";
    const onLogin = pathname === "/auth/login";

    if (status.setupRequired) {
        return onSetup ? null : "/auth/setup";
    }

    if (status.user === null) {
        if (onSetup) {
            return "/auth/login";
        }

        return onLogin ? null : "/auth/login";
    }

    return pathname.startsWith("/auth/") ? "/" : null;
};
