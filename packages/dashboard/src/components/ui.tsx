import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { BACK_LINK_CLASS, PANEL_CLASS } from "./constants.ts";

type BreadcrumbParent = "/" | "/runs" | "/scheduled";

export function Panel({
    children,
    className,
}: {
    readonly children: ReactNode;
    readonly className?: string;
}) {
    return (
        <div className={`${PANEL_CLASS}${className ? ` ${className}` : ""}`}>
            {children}
        </div>
    );
}

export function PanelHeader({
    action,
    meta,
    title,
}: {
    readonly action?: ReactNode;
    readonly meta?: string;
    readonly title: string;
}) {
    return (
        <div className="border-line flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
            <div className="flex min-w-0 flex-wrap items-baseline gap-2">
                <h2 className="text-ink text-[13px] font-semibold">{title}</h2>
                {meta === undefined ? null : (
                    <span className="text-muted-ink font-mono text-[10px] tracking-[0.06em] uppercase">
                        {meta}
                    </span>
                )}
            </div>
            {action}
        </div>
    );
}

export function StatGrid({
    items,
}: {
    readonly items: readonly {
        readonly label: string;
        readonly value: ReactNode;
    }[];
}) {
    return (
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fit,minmax(180px,1fr))]">
            {items.map((item) => (
                <div
                    className="border-line bg-surface min-w-0 rounded-lg border px-4 py-3 shadow-[var(--panel-shadow)]"
                    key={item.label}
                >
                    <dt className="text-muted-ink font-mono text-[10px] font-semibold tracking-[0.08em] uppercase">
                        {item.label}
                    </dt>
                    <dd className="text-ink mt-1.5 text-[13px] break-words">
                        {item.value}
                    </dd>
                </div>
            ))}
        </dl>
    );
}

export function ErrorBanner({ message }: { readonly message: string | null }) {
    if (message === null) {
        return null;
    }

    return (
        <div
            className="border-status-failed-line bg-status-failed-bg text-status-failed-ink my-4 rounded-lg border px-4 py-3 text-[13px] leading-5"
            role="alert"
        >
            {message}
        </div>
    );
}

export function EmptyState({ children }: { readonly children: ReactNode }) {
    return (
        <p className="text-muted-ink px-6 py-12 text-center text-[13px]">
            {children}
        </p>
    );
}

export function PageHeader({
    action,
    description,
    title,
}: {
    readonly action?: ReactNode;
    readonly description?: string;
    readonly title: ReactNode;
}) {
    return (
        <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0">
                <h1 className="text-ink text-2xl leading-8 font-extrabold tracking-[-0.02em] [font-stretch:125%]">
                    {title}
                </h1>
                {description === undefined ? null : (
                    <p className="text-muted-ink mt-1.5 max-w-3xl text-[13px] leading-5">
                        {description}
                    </p>
                )}
            </div>
            {action}
        </div>
    );
}

export function Breadcrumbs({
    current,
    parentLabel,
    parentTo,
}: {
    readonly current: string;
    readonly parentLabel: string;
    readonly parentTo: BreadcrumbParent;
}) {
    return (
        <nav
            aria-label="Breadcrumb"
            className="text-muted-ink mb-4 flex items-center gap-1.5 text-xs"
        >
            <Link className={BACK_LINK_CLASS} to={parentTo}>
                {parentLabel}
            </Link>
            <span aria-hidden="true" className="text-line-strong">
                /
            </span>
            <span className="text-ink">{current}</span>
        </nav>
    );
}
