import { Button } from "@ui-sdk/react/button";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@ui-sdk/react/menu";
import { lazy, Suspense, useState } from "react";

const ScheduleRunDialog = lazy(() =>
    import("./schedule-run-dialog.tsx").then((module) => ({
        default: module.ScheduleRunDialog,
    }))
);

export function SplitRunButton({
    dagKey,
    onRun,
    onSchedule,
}: {
    readonly dagKey: string;
    readonly onRun: () => Promise<void>;
    readonly onSchedule: (cron: string, timezone: string) => Promise<void>;
}) {
    const [scheduleOpen, setScheduleOpen] = useState(false);
    const [scheduleMounted, setScheduleMounted] = useState(false);

    return (
        <>
            <div className="inline-flex">
                <Button
                    aria-label={`Run ${dagKey}`}
                    className="rounded-r-none"
                    data-variant="solid"
                    onClick={onRun}
                >
                    Run
                </Button>
                <Menu>
                    <MenuTrigger
                        aria-label={`Schedule ${dagKey}`}
                        className="rounded-l-none border-l-0"
                        data-variant="solid"
                    >
                        <svg
                            aria-hidden="true"
                            fill="none"
                            height="14"
                            stroke="currentColor"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth="2"
                            viewBox="0 0 24 24"
                            width="14"
                        >
                            <path d="m6 9 6 6 6-6" />
                        </svg>
                    </MenuTrigger>
                    <MenuContent align="end" side="bottom">
                        <MenuItem
                            onSelect={(event) => {
                                event.preventDefault();
                                setScheduleMounted(true);
                                setScheduleOpen(true);
                            }}
                            value="schedule"
                        >
                            Schedule
                        </MenuItem>
                    </MenuContent>
                </Menu>
            </div>
            {scheduleMounted ? (
                <Suspense fallback={null}>
                    <ScheduleRunDialog
                        dagKey={dagKey}
                        onOpenChange={setScheduleOpen}
                        onSchedule={onSchedule}
                        open={scheduleOpen}
                        showTrigger={false}
                    />
                </Suspense>
            ) : null}
        </>
    );
}
