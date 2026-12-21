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
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
            <div className="flex min-w-0 flex-wrap items-baseline gap-2">
                <h2 className="text-[13px] font-semibold text-slate-900 dark:text-slate-100">
                    {title}
                </h2>
                {meta === undefined ? null : (
                    <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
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
                    className="min-w-0 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-slate-900"
                    key={item.label}
                >
                    <dt className="text-[10px] font-semibold tracking-[0.08em] text-slate-500 uppercase dark:text-slate-400">
                        {item.label}
                    </dt>
                    <dd className="mt-1.5 text-[13px] break-words text-slate-800 dark:text-slate-200">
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
            className="my-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] leading-5 text-red-800 dark:border-red-900/70 dark:bg-red-950/30 dark:text-red-200"
            role="alert"
        >
            {message}
        </div>
    );
}

export function EmptyState({ children }: { readonly children: ReactNode }) {
    return (
        <p className="px-6 py-12 text-center text-[13px] text-slate-500 dark:text-slate-400">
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
                <h1 className="text-2xl leading-8 font-semibold tracking-[-0.025em] text-slate-950 dark:text-slate-50">
                    {title}
                </h1>
                {description === undefined ? null : (
                    <p className="mt-1.5 max-w-3xl text-[13px] leading-5 text-slate-500 dark:text-slate-400">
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
            className="mb-4 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400"
        >
            <Link className={BACK_LINK_CLASS} to={parentTo}>
                {parentLabel}
            </Link>
            <span
                aria-hidden="true"
                className="text-slate-300 dark:text-slate-600"
            >
                /
            </span>
            <span className="text-slate-700 dark:text-slate-200">
                {current}
            </span>
        </nav>
    );
}
