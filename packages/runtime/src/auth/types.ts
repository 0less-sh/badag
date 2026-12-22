import { type } from "arktype";

import { LIST_USER_ROLE } from "../db/main/constants.ts";

export const authUserSchema = type({
    email: "string",
    id: "string",
    name: "string",
    role: type.enumerated(...LIST_USER_ROLE),
});

export const authStatusSchema = type({
    setupConfigured: "boolean",
    setupRequired: "boolean",
    user: authUserSchema.or("null"),
});

export const setupInputSchema = type({
    email: "string.email",
    password: "8 <= string <= 128",
    setupKey: "string > 0",
});

export type AuthUser = typeof authUserSchema.infer;

export type AuthStatus = typeof authStatusSchema.infer;

export interface AuthSession {
    readonly session: {
        readonly expiresAt: Date;
        readonly id: string;
    };
    readonly user: AuthUser;
}

export type SetupInput = typeof setupInputSchema.infer;
