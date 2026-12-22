export function BadagMark({ className = "size-5" }: { className?: string }) {
    return (
        <svg aria-hidden viewBox="0 0 32 32" fill="none" className={className}>
            <g stroke="currentColor" strokeWidth="2.1" strokeLinecap="round">
                <path d="M7.5 20.5 13 13" />
                <path d="M13 13 21.5 9" />
                <path d="M13 13 18.5 19.5" />
                <path d="M18.5 19.5 25 16" />
                <path d="M21.5 9 25 16" />
            </g>
            <g fill="currentColor">
                <circle cx="7.5" cy="20.5" r="2.4" />
                <circle cx="13" cy="13" r="2.8" />
                <circle cx="21.5" cy="9" r="2.2" />
                <circle cx="18.5" cy="19.5" r="2.8" />
                <circle cx="25" cy="16" r="2.6" />
            </g>
        </svg>
    );
}
