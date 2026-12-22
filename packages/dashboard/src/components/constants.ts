/** Component-level constants: shared classes, status tones, and option lists. */

export const LINK_CLASS =
    "font-medium text-accent no-underline underline-offset-4 transition-colors hover:text-accent-hover hover:underline";

export const BACK_LINK_CLASS =
    "font-medium text-muted-ink no-underline underline-offset-4 transition-colors hover:text-ink hover:underline";

export const PANEL_CLASS =
    "overflow-hidden rounded-lg border border-line bg-surface shadow-[var(--panel-shadow)]";

export const TABLE_WRAPPER_CLASS = "overflow-x-auto";

export const TABLE_CLASS = "w-full border-collapse text-left text-[13px]";

export const TABLE_BODY_CLASS = "[&>tr:last-child>td]:border-b-0";

export const TABLE_ROW_CLASS = "transition-colors hover:bg-row-hover";

export const TABLE_TH_CLASS =
    "border-b border-line bg-surface-muted px-4 py-2.5 font-mono text-[10px] font-semibold tracking-[0.08em] text-muted-ink uppercase";

export const TABLE_TD_CLASS =
    "border-b border-line px-4 py-3 align-top text-ink";

export const TABLE_MIN_WIDTH_CLASS = "min-w-[760px]";

export const SCHEDULES_TABLE_MIN_WIDTH_CLASS = "min-w-[860px]";

export const NAV_LINK_CLASS =
    "flex items-center gap-2 rounded-md px-3 py-2 text-[13px] font-medium no-underline transition-colors";

export const NAV_ACTIVE_CLASS = "bg-accent-soft font-semibold text-accent";

export const NAV_INACTIVE_CLASS =
    "text-muted-ink hover:bg-accent-soft hover:text-ink";

export const RUN_LINK_CLASS =
    "font-mono text-[12px] font-medium text-accent no-underline underline-offset-4 transition-colors hover:text-accent-hover hover:underline";

export const SORT_BUTTON_CLASS =
    "h-auto w-full justify-start gap-1 rounded-none border-0 bg-transparent px-0 py-0 font-mono text-[10px] font-semibold tracking-[0.08em] text-muted-ink uppercase hover:bg-transparent hover:text-accent disabled:cursor-default";

export interface StatusTone {
    readonly badge: string;
    readonly dot: string;
}

export const STATUS_TONES = {
    failed: {
        badge: "border-status-failed-line bg-status-failed-bg text-status-failed-ink",
        dot: "bg-status-failed-dot",
    },
    neutral: {
        badge: "border-status-neutral-line bg-status-neutral-bg text-status-neutral-ink",
        dot: "bg-status-neutral-dot",
    },
    running: {
        badge: "border-status-running-line bg-status-running-bg text-status-running-ink",
        dot: "bg-status-running-dot",
    },
    succeeded: {
        badge: "border-status-succeeded-line bg-status-succeeded-bg text-status-succeeded-ink",
        dot: "bg-status-succeeded-dot",
    },
} as const satisfies Record<string, StatusTone>;

export type EventOrder = "latest" | "oldest";

export const EVENT_ORDER_OPTIONS = [
    { label: "Latest first", value: "latest" },
    { label: "Oldest first", value: "oldest" },
] as const satisfies readonly {
    readonly label: string;
    readonly value: EventOrder;
}[];
