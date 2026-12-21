/** Component-level constants: shared classes, status tones, and option lists. */

export const LINK_CLASS =
    "font-medium text-blue-700 no-underline underline-offset-4 transition-colors hover:text-blue-900 hover:underline dark:text-blue-400 dark:hover:text-blue-300";

export const BACK_LINK_CLASS =
    "font-medium text-slate-500 no-underline underline-offset-4 transition-colors hover:text-slate-900 hover:underline dark:text-slate-400 dark:hover:text-slate-100";

export const PANEL_CLASS =
    "overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-slate-900";

export const TABLE_WRAPPER_CLASS = "overflow-x-auto";

export const TABLE_CLASS = "w-full border-collapse text-left text-[13px]";

export const TABLE_BODY_CLASS = "[&>tr:last-child>td]:border-b-0";

export const TABLE_ROW_CLASS =
    "transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/30";

export const TABLE_TH_CLASS =
    "border-b border-slate-200 bg-slate-50/70 px-4 py-2.5 text-[10px] font-semibold tracking-[0.08em] text-slate-500 uppercase dark:border-slate-800 dark:bg-slate-950/30 dark:text-slate-400";

export const TABLE_TD_CLASS =
    "border-b border-slate-200 px-4 py-3 align-top text-slate-700 dark:border-slate-800 dark:text-slate-300";

export const TABLE_MIN_WIDTH_CLASS = "min-w-[760px]";

export const SCHEDULES_TABLE_MIN_WIDTH_CLASS = "min-w-[860px]";

export const NAV_LINK_CLASS =
    "flex items-center gap-2 rounded-md px-3 py-2 text-[13px] font-medium no-underline transition-colors";

export const NAV_ACTIVE_CLASS =
    "bg-slate-100 text-slate-950 dark:bg-slate-800 dark:text-slate-50";

export const NAV_INACTIVE_CLASS =
    "text-slate-600 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100";

export const RUN_LINK_CLASS =
    "font-mono text-[12px] font-medium text-blue-700 no-underline underline-offset-4 transition-colors hover:text-blue-900 hover:underline dark:text-blue-400 dark:hover:text-blue-300";

export const SORT_BUTTON_CLASS =
    "h-auto w-full justify-start gap-1 rounded-none border-0 bg-transparent px-0 py-0 text-[10px] font-semibold tracking-[0.08em] text-slate-500 uppercase hover:bg-transparent hover:text-slate-900 disabled:cursor-default dark:text-slate-400 dark:hover:text-slate-100";

export interface StatusTone {
    readonly badge: string;
    readonly dot: string;
}

export const STATUS_TONES = {
    failed: {
        badge: "border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300",
        dot: "bg-red-500 dark:bg-red-400",
    },
    neutral: {
        badge: "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300",
        dot: "bg-slate-400 dark:bg-slate-500",
    },
    running: {
        badge: "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300",
        dot: "bg-amber-500 dark:bg-amber-400",
    },
    succeeded: {
        badge: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300",
        dot: "bg-emerald-500 dark:bg-emerald-400",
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
