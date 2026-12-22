import { useQueryClient } from "@tanstack/react-query";
import { Link, useRouter } from "@tanstack/react-router";
import { Button } from "@ui-sdk/react/button";
import {
    Field,
    FieldDescription,
    FieldError,
    FieldLabel,
} from "@ui-sdk/react/field";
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
    setupAccount,
} from "../lib/auth.ts";
import { errorMessage } from "../lib/format.ts";

const setupKeyError = (value: string): string | null =>
    value.trim().length === 0 ? "Enter the setup key." : null;

const passwordError = (value: string): string | null => {
    if (value.length === 0) {
        return "Choose a password.";
    }

    if (value.length < 8) {
        return "Use at least 8 characters.";
    }

    if (value.length > 128) {
        return "Use at most 128 characters.";
    }

    return null;
};

export function AuthSetupView() {
    const router = useRouter();
    const queryClient = useQueryClient();

    const [setupKey, setSetupKey] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [keyProblem, setKeyProblem] = useState<string | null>(null);
    const [emailProblem, setEmailProblem] = useState<string | null>(null);
    const [passwordProblem, setPasswordProblem] = useState<string | null>(null);
    const [submitError, setSubmitError] = useState<string | null>(null);
    const [pending, setPending] = useState(false);

    const submit = async (event: React.SyntheticEvent<HTMLFormElement>) => {
        event.preventDefault();

        if (pending) {
            return;
        }

        const nextKeyProblem = setupKeyError(setupKey);
        const nextEmailProblem = emailInputError(email);

        const nextPasswordProblem = passwordError(password);

        setKeyProblem(nextKeyProblem);
        setEmailProblem(nextEmailProblem);
        setPasswordProblem(nextPasswordProblem);
        setSubmitError(null);

        if (
            nextKeyProblem !== null ||
            nextEmailProblem !== null ||
            nextPasswordProblem !== null
        ) {
            return;
        }

        setPending(true);

        try {
            await setupAccount({
                email: email.trim(),
                password,
                setupKey: setupKey.trim(),
            });

            const current = queryClient.getQueryData<{
                readonly setupConfigured: boolean;
            }>(AUTH_STATUS_QUERY_KEY);

            queryClient.setQueryData(AUTH_STATUS_QUERY_KEY, {
                setupConfigured: current?.setupConfigured ?? true,
                setupRequired: false,
                user: null,
            });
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
            description="The first account becomes the administrator. Other accounts can be added later."
            footer={
                <p>
                    Already set up?{" "}
                    <Link
                        className="font-medium text-blue-700 no-underline underline-offset-4 hover:underline dark:text-blue-400"
                        to="/auth/login"
                    >
                        Sign in
                    </Link>
                </p>
            }
            title="Create your account"
        >
            <form className="grid gap-5" noValidate onSubmit={submit}>
                <ErrorBanner message={submitError} />
                <Field invalid={keyProblem === null ? undefined : true}>
                    <FieldLabel>Setup key</FieldLabel>
                    <Input
                        autoComplete="off"
                        disabled={pending}
                        name="setupKey"
                        onValueChange={(value) => {
                            setSetupKey(value);

                            if (keyProblem !== null) {
                                setKeyProblem(setupKeyError(value));
                            }

                            setSubmitError(null);
                        }}
                        placeholder="One-time setup key"
                        type="password"
                        value={setupKey}
                    />
                    <FieldDescription>
                        Provided through the BADAG_SETUP_KEY environment
                        variable.
                    </FieldDescription>
                    {keyProblem === null ? null : (
                        <FieldError match>{keyProblem}</FieldError>
                    )}
                </Field>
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
                        autoComplete="new-password"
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
                        <PasswordInputControl placeholder="At least 8 characters" />
                        <PasswordInputToggle aria-label="Show password">
                            {({ visible }) => (visible ? "Hide" : "Show")}
                        </PasswordInputToggle>
                    </PasswordInput>
                    <FieldDescription>
                        At least 8 characters. You can change it later.
                    </FieldDescription>
                    {passwordProblem === null ? null : (
                        <FieldError match>{passwordProblem}</FieldError>
                    )}
                </Field>
                <Button disabled={pending} type="submit">
                    {pending ? "Creating account..." : "Complete setup"}
                </Button>
            </form>
        </AuthCard>
    );
}
