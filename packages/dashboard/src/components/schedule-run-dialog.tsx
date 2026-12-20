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

import { errorMessage } from "../format.ts";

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
    const [error, setError] = useState<string | null>(null);

    const submit = async (event: React.SyntheticEvent<HTMLFormElement>) => {
        event.preventDefault();

        if (pending) {
            return;
        }

        const expression = cron.trim();
        const zone = timezone.trim();

        if (expression.length === 0) {
            setError("Enter a cron expression.");

            return;
        }

        if (zone.length === 0) {
            setError("Enter a timezone.");

            return;
        }

        setPending(true);
        setError(null);

        try {
            await onSchedule(expression, zone);
            setOpen(false);
            setCron("");
        } catch (scheduleError) {
            setError(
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
                setError(null);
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
                    <Field invalid={error === null ? undefined : true}>
                        <FieldLabel>Cron expression</FieldLabel>
                        <Input
                            disabled={pending}
                            name="cron"
                            onValueChange={(value) => {
                                setCron(value);
                                setError(null);
                            }}
                            placeholder="0 6 * * *"
                            required
                            value={cron}
                        />
                        <FieldDescription>
                            Five fields: minute, hour, day, month, and weekday.
                        </FieldDescription>
                        {error === null ? null : (
                            <FieldError match>{error}</FieldError>
                        )}
                    </Field>
                    <Field>
                        <FieldLabel>Timezone</FieldLabel>
                        <Input
                            disabled={pending}
                            name="timezone"
                            onValueChange={(value) => {
                                setTimezone(value);
                                setError(null);
                            }}
                            required
                            value={timezone}
                        />
                        <FieldDescription>
                            IANA timezone, such as UTC or Asia/Jakarta.
                        </FieldDescription>
                    </Field>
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
