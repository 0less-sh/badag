import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldError, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import {
    PasswordInput,
    PasswordInputControl,
    PasswordInputToggle,
} from "@ui-sdk/react/password-input";
import { useState } from "react";

import { AuthCard } from "../components/auth-card.tsx";
import { ErrorBanner } from "../components/ui.tsx";
import {
    AUTH_STATUS_QUERY_KEY,
    emailInputError,
    fetchAuthStatus,
    signInAccount,
} from "../lib/auth.ts";
import { errorMessage } from "../lib/format.ts";

export function AuthLoginView() {
    const router = useRouter();
    const queryClient = useQueryClient();

    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [emailProblem, setEmailProblem] = useState<string | null>(null);
    const [passwordProblem, setPasswordProblem] = useState<string | null>(null);
    const [submitError, setSubmitError] = useState<string | null>(null);
    const [pending, setPending] = useState(false);

    const submit = async (event: React.SyntheticEvent<HTMLFormElement>) => {
        event.preventDefault();

        if (pending) {
            return;
        }

        const nextEmailProblem = emailInputError(email);

        const nextPasswordProblem =
            password.length === 0 ? "Enter your password." : null;

        setEmailProblem(nextEmailProblem);
        setPasswordProblem(nextPasswordProblem);
        setSubmitError(null);

        if (nextEmailProblem !== null || nextPasswordProblem !== null) {
            return;
        }

        setPending(true);

        try {
            await signInAccount({ email: email.trim(), password });
            const status = await fetchAuthStatus();

            queryClient.setQueryData(AUTH_STATUS_QUERY_KEY, status);
            await router.invalidate();
        } catch (error) {
            setSubmitError(
                error instanceof Error ? errorMessage(error) : String(error)
            );
        } finally {
            setPending(false);
        }
    };

    return (
        <AuthCard
            description="Sign in to inspect DAGs, schedules, and runs."
            title="Sign in"
        >
            <form className="grid gap-5" noValidate onSubmit={submit}>
                <ErrorBanner message={submitError} />
                <Field invalid={emailProblem === null ? undefined : true}>
                    <FieldLabel>Email</FieldLabel>
                    <Input
                        autoComplete="email"
                        disabled={pending}
                        name="email"
                        onValueChange={(value) => {
                            setEmail(value);

                            if (emailProblem !== null) {
                                setEmailProblem(emailInputError(value));
                            }

                            setSubmitError(null);
                        }}
                        placeholder="you@example.com"
                        type="email"
                        value={email}
                    />
                    {emailProblem === null ? null : (
                        <FieldError match>{emailProblem}</FieldError>
                    )}
                </Field>
                <Field invalid={passwordProblem === null ? undefined : true}>
                    <FieldLabel>Password</FieldLabel>
                    <PasswordInput
                        autoComplete="current-password"
                        disabled={pending}
                        name="password"
                        onValueChange={(value) => {
                            setPassword(value);

                            if (passwordProblem !== null) {
                                setPasswordProblem(null);
                            }

                            setSubmitError(null);
                        }}
                        value={password}
                    >
                        <PasswordInputControl />
                        <PasswordInputToggle aria-label="Show password">
                            {({ visible }) => (visible ? "Hide" : "Show")}
                        </PasswordInputToggle>
                    </PasswordInput>
                    {passwordProblem === null ? null : (
                        <FieldError match>{passwordProblem}</FieldError>
                    )}
                </Field>
                <Button disabled={pending} type="submit">
                    {pending ? "Signing in..." : "Sign in"}
                </Button>
            </form>
        </AuthCard>
    );
}
