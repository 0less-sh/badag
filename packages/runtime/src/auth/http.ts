import { type } from "arktype";
import { APIError } from "better-auth";
import { count } from "drizzle-orm";

import { AUTH_BASE_PATH } from "../constants.ts";
import { schema } from "../db/main/index.ts";
import { ensureMainMigrations } from "../db/main/migrate.ts";
import type { RuntimeEnv } from "../env.ts";
import { mainDb } from "../runtime/catalog.ts";
import { authConfigIssue, createAuth, setupKeyIssue } from "./config.ts";
import type { BadagAuth } from "./config.ts";
import { isTrustedRequestOrigin, requestOrigin } from "./origin.ts";
import { setupInputSchema } from "./types.ts";
import type { AuthSession, AuthStatus, AuthUser } from "./types.ts";

const AUTH_ENDPOINTS = {
    "/get-session": true,
    "/ok": true,
    "/sign-in/email": true,
    "/sign-out": true,
} as const satisfies Readonly<Record<string, true>>;

const NO_STORE = { "cache-control": "no-store" } as const;

type JsonBody = Readonly<Record<string, unknown>>;

const json = (body: JsonBody, init?: ResponseInit): Response =>
    Response.json(body, {
        ...init,
        headers: { ...NO_STORE, ...init?.headers },
    });

const toAuthUser = (user: {
    readonly email: string;
    readonly id: string;
    readonly name: string;
    readonly role?: unknown;
}): AuthUser => ({
    email: user.email,
    id: user.id,
    name: user.name,
    role: user.role === "admin" ? "admin" : "user",
});

const readSession = async (
    auth: BadagAuth,
    request: Request
): Promise<AuthSession | null> => {
    const result = await auth.api.getSession({
        headers: request.headers,
    });

    if (result === null) {
        return null;
    }

    return {
        session: {
            expiresAt: new Date(result.session.expiresAt),
            id: result.session.id,
        },
        user: toAuthUser(result.user),
    };
};

export type SessionResolution =
    | { readonly ok: true; readonly session: AuthSession }
    | { readonly ok: false; readonly response: Response };

/** Resolve the signed-in user for a protected request. */
export async function resolveRequestSession(
    env: RuntimeEnv,
    request: Request
): Promise<SessionResolution> {
    await ensureMainMigrations(env.MAIN_DB);

    const issue = authConfigIssue(env);

    if (issue !== null) {
        return {
            ok: false,
            response: json({ error: issue }, { status: 503 }),
        };
    }

    const auth = createAuth(env, requestOrigin(request));
    const session = await readSession(auth, request);

    if (session === null) {
        return {
            ok: false,
            response: json({ error: "Unauthorized" }, { status: 401 }),
        };
    }

    return { ok: true, session };
}

/** Validate the session and browser Origin for a run event WebSocket upgrade. */
export async function authorizeRuntimeWebSocket(
    env: RuntimeEnv,
    request: Request
): Promise<Response | null> {
    if (!isTrustedRequestOrigin(request, request.headers.get("Origin"))) {
        return json({ error: "Forbidden" }, { status: 403 });
    }

    const result = await resolveRequestSession(env, request);

    return result.ok ? null : result.response;
}

const setupKeyMatches = async (
    provided: string,
    expected: string
): Promise<boolean> => {
    const encoder = new TextEncoder();

    const [providedDigest, expectedDigest] = await Promise.all([
        crypto.subtle.digest("SHA-256", encoder.encode(provided)),
        crypto.subtle.digest("SHA-256", encoder.encode(expected)),
    ]);

    const left = new Uint8Array(providedDigest);
    const right = new Uint8Array(expectedDigest);
    // oxlint-disable-next-line eslint/no-bitwise -- constant-time comparison.
    let difference = left.length ^ right.length;

    for (let index = 0; index < left.length; index += 1) {
        // oxlint-disable-next-line eslint/no-bitwise -- constant-time comparison.
        difference |= (left[index] ?? 0) ^ (right[index] ?? 0);
    }

    return difference === 0;
};

const setupStatus = async (
    env: RuntimeEnv,
    request: Request
): Promise<Response> => {
    const issue = authConfigIssue(env);

    if (issue !== null) {
        return json({ error: issue }, { status: 503 });
    }

    const auth = createAuth(env, requestOrigin(request));
    const session = await readSession(auth, request);
    const setupConfigured = setupKeyIssue(env) === null;

    if (session !== null) {
        return json({
            setupConfigured,
            setupRequired: false,
            user: session.user,
        } satisfies AuthStatus);
    }

    const [row] = await mainDb(env)
        .select({ total: count() })
        .from(schema.user);

    return json({
        setupConfigured,
        setupRequired: (row?.total ?? 0) === 0,
        user: null,
    } satisfies AuthStatus);
};

const completeSetup = async (
    env: RuntimeEnv,
    request: Request
): Promise<Response> => {
    if (!isTrustedRequestOrigin(request, request.headers.get("Origin"))) {
        return json({ error: "Forbidden" }, { status: 403 });
    }

    const secretIssue = authConfigIssue(env);

    if (secretIssue !== null) {
        return json({ error: secretIssue }, { status: 503 });
    }

    const keyIssue = setupKeyIssue(env);

    if (keyIssue !== null) {
        return json({ error: keyIssue }, { status: 503 });
    }

    let body: unknown;

    try {
        body = await request.json();
    } catch {
        return json({ error: "Request body must be JSON." }, { status: 400 });
    }

    const parsed = setupInputSchema(body);

    if (parsed instanceof type.errors) {
        return json({ error: parsed.summary }, { status: 400 });
    }

    const expectedKey = env.BADAG_SETUP_KEY ?? "";

    if (!(await setupKeyMatches(parsed.setupKey, expectedKey))) {
        return json({ error: "Invalid setup key." }, { status: 401 });
    }

    // Ensure every bundled migration is applied before checking or writing user
    // rows, including on a brand-new production database.
    await ensureMainMigrations(env.MAIN_DB);

    const db = mainDb(env);

    const [existing] = await db
        .select({ id: schema.user.id })
        .from(schema.user)
        .limit(1);

    if (existing !== undefined) {
        return json(
            { error: "Setup has already been completed." },
            { status: 409 }
        );
    }

    const claim = await env.MAIN_DB.prepare(
        "INSERT INTO auth_setup (id) VALUES (1) ON CONFLICT (id) DO NOTHING RETURNING id"
    ).all<{ id: number }>();

    if ((claim.results ?? []).length === 0) {
        return json(
            { error: "Setup has already been completed." },
            { status: 409 }
        );
    }

    const auth = createAuth(env, requestOrigin(request));
    const [rawLocalPart] = parsed.email.split("@");
    const localPart = rawLocalPart ?? "";

    try {
        const created = await auth.api.createUser({
            body: {
                email: parsed.email,
                name: localPart.length > 0 ? localPart : parsed.email,
                password: parsed.password,
                role: "admin",
            },
        });

        return json({ user: toAuthUser(created.user) }, { status: 201 });
    } catch (error) {
        // Release the claim only when no user was created, so a transient
        // failure can be retried while a partial account still blocks setup.
        const [stored] = await db
            .select({ id: schema.user.id })
            .from(schema.user)
            .limit(1);

        if (stored === undefined) {
            await env.MAIN_DB.prepare(
                "DELETE FROM auth_setup WHERE id = 1"
            ).run();
        }

        let message = "Could not create the administrator account.";

        if (error instanceof APIError) {
            message = error.body?.message || error.message;
        } else if (error instanceof Error) {
            const { message: errorMessage } = error;

            message = errorMessage;
        }

        return json({ error: message }, { status: 500 });
    }
};

/**
 * Serve `/api/auth/*`.
 *
 * Only the login/session/logout endpoints are public; account creation and
 * administrator endpoints stay unreachable over HTTP. Setup is the sole
 * account-creation path and is protected by the one-time setup key.
 */
export async function handleAuthRequest(
    env: RuntimeEnv,
    request: Request
): Promise<Response> {
    await ensureMainMigrations(env.MAIN_DB);

    const { pathname } = new URL(request.url);

    const relative =
        pathname === AUTH_BASE_PATH
            ? "/"
            : pathname.slice(AUTH_BASE_PATH.length);

    if (relative === "/status") {
        if (request.method !== "GET" && request.method !== "HEAD") {
            return json(
                { error: "Method not allowed." },
                { status: 405, headers: { Allow: "GET" } }
            );
        }

        return await setupStatus(env, request);
    }

    if (relative === "/setup") {
        if (request.method !== "POST") {
            return json(
                { error: "Method not allowed." },
                { status: 405, headers: { Allow: "POST" } }
            );
        }

        return await completeSetup(env, request);
    }

    if (!Object.hasOwn(AUTH_ENDPOINTS, relative)) {
        return json({ error: "Not found." }, { status: 404 });
    }

    const issue = authConfigIssue(env);

    if (issue !== null) {
        return json({ error: issue }, { status: 503 });
    }

    const auth = createAuth(env, requestOrigin(request));

    return await auth.handler(request);
}
