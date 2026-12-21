import { cronExpressionError, isValidTimezone } from "@badag/runtime/cron";
import { Button } from "@ui-sdk/react/button";
import {
    Dialog,
    DialogBackdrop,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogTitle,
    DialogTrigger,
} from "@ui-sdk/react/dialog";
import {
    Field,
    FieldDescription,
    FieldError,
    FieldLabel,
} from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { useState } from "react";

import { errorMessage } from "../lib/format.ts";

const timezoneMessage = (value: string): string | null => {
    const zone = value.trim();

    if (zone.length === 0) {
        return "Enter a timezone.";
    }

    return isValidTimezone(zone) ? null : "Enter a valid timezone.";
};

export function ScheduleRunDialog({
    dagKey,
    onOpenChange,
    onSchedule,
    open: controlledOpen,
    showTrigger = true,
}: {
    readonly dagKey: string;
    readonly onOpenChange?: (open: boolean) => void;
    readonly onSchedule: (cron: string, timezone: string) => Promise<void>;
    readonly open?: boolean;
    readonly showTrigger?: boolean;
}) {
    const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
    const open = controlledOpen ?? uncontrolledOpen;

    const setOpen = (next: boolean) => {
        if (controlledOpen === undefined) {
            setUncontrolledOpen(next);
        }

        onOpenChange?.(next);
    };

    const [cron, setCron] = useState("");

    const [timezone, setTimezone] = useState(
        () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"
    );

    const [pending, setPending] = useState(false);
    const [cronError, setCronError] = useState<string | null>(null);
    const [timezoneError, setTimezoneError] = useState<string | null>(null);
    const [submitError, setSubmitError] = useState<string | null>(null);

    const submit = async (event: React.SyntheticEvent<HTMLFormElement>) => {
        event.preventDefault();

        if (pending) {
            return;
        }

        const expression = cron.trim();
        const zone = timezone.trim();
        const nextCronError = cronExpressionError(expression);
        const nextTimezoneError = timezoneMessage(zone);

        setCronError(nextCronError);
        setTimezoneError(nextTimezoneError);
        setSubmitError(null);

        if (nextCronError !== null || nextTimezoneError !== null) {
            return;
        }

        setPending(true);

        try {
            await onSchedule(expression, zone);
            setOpen(false);
            setCron("");
        } catch (scheduleError) {
            setSubmitError(
                scheduleError instanceof Error
                    ? errorMessage(scheduleError)
                    : String(scheduleError)
            );
        } finally {
            setPending(false);
        }
    };

    return (
        <Dialog
            onOpenChange={(nextOpen, details) => {
                if (!nextOpen && pending) {
                    details.cancel();

                    return;
                }

                setOpen(nextOpen);
                setCronError(null);
                setTimezoneError(null);
                setSubmitError(null);
            }}
            open={open}
        >
            {showTrigger ? (
                <DialogTrigger>Schedule {dagKey}</DialogTrigger>
            ) : null}
            <DialogBackdrop />
            <DialogContent>
                <div className="grid gap-1.5">
                    <DialogTitle>Schedule {dagKey}</DialogTitle>
                    <DialogDescription className="mt-0">
                        Create a recurring schedule with a cron expression.
                    </DialogDescription>
                </div>
                <form className="mt-5 grid gap-5" noValidate onSubmit={submit}>
                    <Field invalid={cronError === null ? undefined : true}>
                        <FieldLabel>Cron expression</FieldLabel>
                        <Input
                            disabled={pending}
                            name="cron"
                            onValueChange={(value) => {
                                setCron(value);

                                if (cronError !== null) {
                                    setCronError(cronExpressionError(value));
                                }

                                setSubmitError(null);
                            }}
                            placeholder="0 6 * * *"
                            required
                            value={cron}
                        />
                        <FieldDescription>
                            Five fields: minute, hour, day, month, and weekday.
                        </FieldDescription>
                        {cronError === null ? null : (
                            <FieldError match>{cronError}</FieldError>
                        )}
                    </Field>
                    <Field invalid={timezoneError === null ? undefined : true}>
                        <FieldLabel>Timezone</FieldLabel>
                        <Input
                            disabled={pending}
                            name="timezone"
                            onValueChange={(value) => {
                                setTimezone(value);

                                if (timezoneError !== null) {
                                    setTimezoneError(timezoneMessage(value));
                                }

                                setSubmitError(null);
                            }}
                            required
                            value={timezone}
                        />
                        <FieldDescription>
                            IANA timezone, such as UTC or Asia/Jakarta.
                        </FieldDescription>
                        {timezoneError === null ? null : (
                            <FieldError match>{timezoneError}</FieldError>
                        )}
                    </Field>
                    {submitError === null ? null : (
                        <p
                            className="text-[12px] text-red-700 dark:text-red-300"
                            role="alert"
                        >
                            {submitError}
                        </p>
                    )}
                    <div className="flex flex-wrap justify-end gap-2">
                        <DialogClose disabled={pending}>Cancel</DialogClose>
                        <Button
                            aria-label="Create schedule"
                            data-variant="solid"
                            disabled={pending}
                            focusableWhenDisabled
                            type="submit"
                        >
                            {pending ? "Creating..." : "Create schedule"}
                        </Button>
                    </div>
                </form>
            </DialogContent>
        </Dialog>
    );
}
