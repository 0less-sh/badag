import { describe, expect, it } from "vite-plus/test";

import { MAIN_MIGRATIONS } from "../db/main/migrate.ts";
import { createTestD1Database } from "../db/main/test-d1.ts";
import type { RuntimeEnv } from "../env.ts";
import {
    authorizeRuntimeWebSocket,
    handleAuthRequest,
    resolveRequestSession,
} from "./http.ts";
import type { SessionResolution } from "./http.ts";

const ORIGIN = "https://badag.test";
const SETUP_KEY = "first-run-setup-key";
const EMAIL = "Admin@Example.com";
const PASSWORD = "correct horse battery";

const createEnv = (overrides: Partial<RuntimeEnv> = {}): RuntimeEnv => ({
    BADAG_SETUP_KEY: SETUP_KEY,
    BETTER_AUTH_SECRET: "test-secret-0123456789-abcdefghij",
    MAIN_DB: createTestD1Database(),
    ...overrides,
});

const requestInit = (
    method: string,
    body?: Readonly<Record<string, unknown>>,
    overrides: Readonly<Record<string, string>> = {}
): RequestInit => {
    const baseHeaders = {
        "cf-connecting-ip": "203.0.113.10",
        origin: ORIGIN,
        ...overrides,
    };

    return {
        body: body === undefined ? undefined : JSON.stringify(body),
        headers:
            body === undefined
                ? baseHeaders
                : { ...baseHeaders, "content-type": "application/json" },
        method,
    };
};

const authRequest = (
    env: RuntimeEnv,
    path: string,
    init: RequestInit
): Promise<Response> =>
    handleAuthRequest(env, new Request(`${ORIGIN}${path}`, init));

const cookieHeader = (response: Response): string =>
    response.headers
        .getSetCookie()
        .map((cookie) => cookie.split(";")[0])
        .filter((pair) => pair.length > 0)
        .join("; ");

const setup = (env: RuntimeEnv): Promise<Response> =>
    authRequest(
        env,
        "/api/auth/setup",
        requestInit("POST", {
            email: EMAIL,
            password: PASSWORD,
            setupKey: SETUP_KEY,
        })
    );

const signIn = (env: RuntimeEnv, password = PASSWORD): Promise<Response> =>
    authRequest(
        env,
        "/api/auth/sign-in/email",
        requestInit("POST", { email: EMAIL, password })
    );

const acceptedSession = (resolution: SessionResolution) => {
    if (!resolution.ok) {
        throw new Error("Expected an authenticated session");
    }

    return resolution;
};

const rejectedSession = (resolution: SessionResolution) => {
    if (resolution.ok) {
        throw new Error("Expected a rejected session");
    }

    return resolution;
};

const awaitableResponse = async (
    env: RuntimeEnv,
    path: string,
    init: RequestInit
): Promise<{ readonly body: unknown; readonly status: number }> => {
    const response = await authRequest(env, path, init);

    return { body: await response.json(), status: response.status };
};

describe("auth HTTP endpoints", () => {
    it("reports setup required on a fresh database and migrates it", async () => {
        const env = createEnv();

        const response = await authRequest(
            env,
            "/api/auth/status",
            requestInit("GET")
        );

        expect({
            body: await response.json(),
            status: response.status,
        }).toStrictEqual({
            body: {
                setupConfigured: true,
                setupRequired: true,
                user: null,
            },
            status: 200,
        });

        const migrations = await env.MAIN_DB.prepare(
            "SELECT name FROM d1_migrations"
        ).all();

        expect(migrations).toMatchObject({
            results: MAIN_MIGRATIONS.map((migration) => ({
                name: migration.name,
            })),
        });
    });

    it("rejects a wrong setup key and cross-origin setup", async () => {
        const env = createEnv();

        const wrongKey = await authRequest(
            env,
            "/api/auth/setup",
            requestInit("POST", {
                email: EMAIL,
                password: PASSWORD,
                setupKey: "not-the-key",
            })
        );

        const badOrigin = await authRequest(
            env,
            "/api/auth/setup",
            requestInit(
                "POST",
                { email: EMAIL, password: PASSWORD, setupKey: SETUP_KEY },
                { origin: "https://evil.test" }
            )
        );

        expect({
            badOrigin: badOrigin.status,
            wrongKey: wrongKey.status,
        }).toStrictEqual({ badOrigin: 403, wrongKey: 401 });

        const users = await env.MAIN_DB.prepare(
            "SELECT count(*) AS total FROM user"
        ).first<{ total: number }>();

        expect(users?.total).toBe(0);
    });

    it("reports missing setup key and short auth secret configuration", async () => {
        const noKeyEnv = createEnv({ BADAG_SETUP_KEY: undefined });

        const notConfigured = await awaitableResponse(
            noKeyEnv,
            "/api/auth/setup",
            requestInit("POST", {
                email: EMAIL,
                password: PASSWORD,
                setupKey: SETUP_KEY,
            })
        );

        expect(notConfigured).toStrictEqual({
            body: { error: "BADAG_SETUP_KEY is not configured." },
            status: 503,
        });

        const shortSecretEnv = createEnv({ BETTER_AUTH_SECRET: "too-short" });

        const shortSecret = await awaitableResponse(
            shortSecretEnv,
            "/api/auth/status",
            requestInit("GET")
        );

        expect(shortSecret.status).toBe(503);
    });

    it("migrates and creates the first administrator once", async () => {
        const env = createEnv();
        const created = await setup(env);

        expect({
            cookie: created.headers.get("set-cookie"),
            status: created.status,
        }).toStrictEqual({ cookie: null, status: 201 });
        await expect(created.json()).resolves.toMatchObject({
            user: {
                email: "admin@example.com",
                name: "Admin",
                role: "admin",
            },
        });

        const account = await env.MAIN_DB.prepare(
            "SELECT password FROM account WHERE provider_id = 'credential'"
        ).first<{ password: string }>();

        expect({
            hashed: account?.password !== PASSWORD,
            present: Boolean(account?.password),
        }).toStrictEqual({ hashed: true, present: true });

        const repeated = await awaitableResponse(
            env,
            "/api/auth/setup",
            requestInit("POST", {
                email: EMAIL,
                password: PASSWORD,
                setupKey: SETUP_KEY,
            })
        );

        expect(repeated).toStrictEqual({
            body: { error: "Setup has already been completed." },
            status: 409,
        });
    });

    it("allows only one concurrent setup request to create an administrator", async () => {
        const env = createEnv();

        const first = authRequest(
            env,
            "/api/auth/setup",
            requestInit("POST", {
                email: "first@example.com",
                password: PASSWORD,
                setupKey: SETUP_KEY,
            })
        );

        const second = authRequest(
            env,
            "/api/auth/setup",
            requestInit("POST", {
                email: "second@example.com",
                password: PASSWORD,
                setupKey: SETUP_KEY,
            })
        );

        const [firstResponse, secondResponse] = await Promise.all([
            first,
            second,
        ]);

        expect(
            [firstResponse.status, secondResponse.status].toSorted(
                (a, b) => a - b
            )
        ).toStrictEqual([201, 409]);

        const users = await env.MAIN_DB.prepare(
            "SELECT count(*) AS total FROM user"
        ).first<{ total: number }>();

        expect(users?.total).toBe(1);
    });

    it("rejects wrong credentials and signs in with a session cookie", async () => {
        const env = createEnv();
        await setup(env);

        const wrong = await signIn(env, "wrong password");

        expect(wrong.status).toBe(401);

        const signedIn = await signIn(env);
        const cookie = cookieHeader(signedIn);

        expect({
            hasCookie: cookie.includes("better-auth.session_token="),
            status: signedIn.status,
        }).toStrictEqual({ hasCookie: true, status: 200 });

        const status = await authRequest(
            env,
            "/api/auth/status",
            requestInit("GET", undefined, { cookie })
        );

        await expect(status.json()).resolves.toMatchObject({
            setupConfigured: true,
            setupRequired: false,
            user: {
                email: "admin@example.com",
                role: "admin",
            },
        });
    });

    it("resolves protected sessions only when a valid session exists", async () => {
        const env = createEnv();
        await setup(env);
        const cookie = cookieHeader(await signIn(env));

        const anonymous = await resolveRequestSession(
            env,
            new Request(`${ORIGIN}/api/dags`, requestInit("GET"))
        );

        expect(rejectedSession(anonymous).response.status).toBe(401);

        const authenticated = await resolveRequestSession(
            env,
            new Request(
                `${ORIGIN}/api/dags`,
                requestInit("GET", undefined, { cookie })
            )
        );

        expect(acceptedSession(authenticated).session.user).toMatchObject({
            email: "admin@example.com",
            role: "admin",
        });
    });

    it("signs out and invalidates the old session cookie", async () => {
        const env = createEnv();
        await setup(env);
        const cookie = cookieHeader(await signIn(env));

        const signedOut = await authRequest(
            env,
            "/api/auth/sign-out",
            requestInit("POST", {}, { cookie })
        );

        expect(signedOut.status).toBe(200);

        const afterSignOut = await authRequest(
            env,
            "/api/auth/status",
            requestInit("GET", undefined, { cookie })
        );

        await expect(afterSignOut.json()).resolves.toMatchObject({
            user: null,
        });
    });

    it("keeps public sign-up and admin endpoints unreachable", async () => {
        const env = createEnv();

        const signUp = await authRequest(
            env,
            "/api/auth/sign-up/email",
            requestInit("POST", {
                email: "other@example.com",
                name: "Other",
                password: PASSWORD,
            })
        );

        const admin = await authRequest(
            env,
            "/api/auth/admin/create-user",
            requestInit("POST", {
                email: "other@example.com",
                name: "Other",
                password: PASSWORD,
                role: "admin",
            })
        );

        expect({
            admin: admin.status,
            signUp: signUp.status,
        }).toStrictEqual({ admin: 404, signUp: 404 });
    });

    it("authorizes the run event WebSocket with a session and same origin", async () => {
        const env = createEnv();
        await setup(env);
        const cookie = cookieHeader(await signIn(env));

        const upgrade = (
            headers: Readonly<Record<string, string>>,
            url = `${ORIGIN}/api/runs/1/events`
        ) =>
            new Request(url, {
                headers: {
                    "cf-connecting-ip": "203.0.113.10",
                    cookie,
                    origin: ORIGIN,
                    upgrade: "websocket",
                    ...headers,
                },
            });

        const valid = await authorizeRuntimeWebSocket(env, upgrade({}));

        const hostMapped = await authorizeRuntimeWebSocket(
            env,
            upgrade(
                { host: "badag.test" },
                "https://127.0.0.1:5173/api/runs/1/events"
            )
        );

        const crossOrigin = await authorizeRuntimeWebSocket(
            env,
            upgrade({ origin: "https://evil.test" })
        );

        const anonymous = await authorizeRuntimeWebSocket(
            env,
            new Request(`${ORIGIN}/api/runs/1/events`, {
                headers: {
                    "cf-connecting-ip": "203.0.113.10",
                    origin: ORIGIN,
                    upgrade: "websocket",
                },
            })
        );

        expect({
            crossOrigin: crossOrigin?.status,
            hostMapped: hostMapped === null,
            valid: valid === null,
        }).toStrictEqual({
            crossOrigin: 403,
            hostMapped: true,
            valid: true,
        });
        expect(anonymous?.status).toBe(401);
    });
});
