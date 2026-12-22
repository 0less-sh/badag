export function BrandMark() {
    return (
        <span
            aria-hidden="true"
            className="inline-flex size-7 items-center justify-center rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950"
        >
            <svg
                fill="none"
                height="16"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="1.7"
                viewBox="0 0 24 24"
                width="16"
            >
                <circle cx="5" cy="12" r="2.5" />
                <circle cx="19" cy="7" r="2.5" />
                <circle cx="19" cy="17" r="2.5" />
                <path d="M7.2 11.2 16.7 8.1M7.2 12.8 16.7 15.9" />
            </svg>
        </span>
    );
}
