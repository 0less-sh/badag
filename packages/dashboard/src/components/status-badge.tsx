interface StatusTone {
    readonly badge: string;
    readonly dot: string;
}

const NEUTRAL_TONE: StatusTone = {
    badge: "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300",
    dot: "bg-slate-400 dark:bg-slate-500",
};

const FAILED_TONE: StatusTone = {
    badge: "border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300",
    dot: "bg-red-500 dark:bg-red-400",
};

const RUNNING_TONE: StatusTone = {
    badge: "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300",
    dot: "bg-amber-500 dark:bg-amber-400",
};

const SUCCEEDED_TONE: StatusTone = {
    badge: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300",
    dot: "bg-emerald-500 dark:bg-emerald-400",
};

export function StatusBadge({ status }: { readonly status: string }) {
    let tone = NEUTRAL_TONE;

    if (status === "failed") {
        tone = FAILED_TONE;
    } else if (status === "running") {
        tone = RUNNING_TONE;
    } else if (status === "succeeded") {
        tone = SUCCEEDED_TONE;
    }

    return (
        <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] leading-4 font-medium capitalize ${tone.badge}`}
        >
            <span
                aria-hidden="true"
                className={`size-1.5 rounded-full ${tone.dot}`}
            />
            {status}
        </span>
    );
}
