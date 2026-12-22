import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { betterAuth } from "better-auth/minimal";
import { admin } from "better-auth/plugins/admin";

import { AUTH_BASE_PATH } from "../constants.ts";
import { schema } from "../db/main/index.ts";
import type { RuntimeEnv } from "../env.ts";
import { mainDb } from "../runtime/catalog.ts";

export const MIN_BETTER_AUTH_SECRET_LENGTH = 32;

/** Why authentication cannot run in this environment, or `null` when it can. */
export const authConfigIssue = (env: RuntimeEnv): string | null => {
    const secret = env.BETTER_AUTH_SECRET;

    if (secret === undefined || secret.trim().length === 0) {
        return "BETTER_AUTH_SECRET is not configured.";
    }

    if (secret.length < MIN_BETTER_AUTH_SECRET_LENGTH) {
        return `BETTER_AUTH_SECRET must be at least ${MIN_BETTER_AUTH_SECRET_LENGTH} characters long.`;
    }

    return null;
};

/** Why the one-time setup flow cannot run, or `null` when it can. */
export const setupKeyIssue = (env: RuntimeEnv): string | null => {
    const setupKey = env.BADAG_SETUP_KEY;

    if (setupKey === undefined || setupKey.trim().length === 0) {
        return "BADAG_SETUP_KEY is not configured.";
    }

    return null;
};

/** Build a request-scoped Better Auth instance bound to the main D1 catalog. */
export const createAuth = (env: RuntimeEnv, origin: string) =>
    betterAuth({
        advanced: {
            ipAddress: {
                disableIpTracking: false,
                ipAddressHeaders: ["cf-connecting-ip", "x-forwarded-for"],
            },
        },
        appName: "Badag",
        basePath: AUTH_BASE_PATH,
        baseURL: origin,
        database: drizzleAdapter(mainDb(env), {
            provider: "sqlite",
            schema,
        }),
        emailAndPassword: {
            autoSignIn: false,
            disableSignUp: true,
            enabled: true,
            maxPasswordLength: 128,
            minPasswordLength: 8,
        },
        plugins: [
            admin({
                adminRoles: ["admin"],
                defaultRole: "user",
            }),
        ],
        rateLimit: {
            customRules: {
                "/sign-in/email": { max: 10, window: 60 },
            },
            enabled: true,
            max: 100,
            storage: "database",
            window: 60,
        },
        secret: env.BETTER_AUTH_SECRET,
        session: {
            expiresIn: 60 * 60 * 24 * 7,
            updateAge: 60 * 60 * 24,
        },
        telemetry: { enabled: false },
        trustedOrigins: [origin],
    });

export interface BadagAuth {
    readonly api: {
        readonly createUser: (input: {
            readonly body: {
                readonly email: string;
                readonly name: string;
                readonly password: string;
                readonly role: "admin" | "user";
            };
        }) => Promise<{
            readonly user: {
                readonly email: string;
                readonly id: string;
                readonly name: string;
                readonly role?: unknown;
            };
        }>;
        readonly getSession: (input: { readonly headers: Headers }) => Promise<{
            readonly session: {
                readonly expiresAt: Date;
                readonly id: string;
            };
            readonly user: {
                readonly email: string;
                readonly id: string;
                readonly name: string;
                readonly role?: unknown;
            };
        } | null>;
    };
    readonly handler: (request: Request) => Promise<Response>;
}
