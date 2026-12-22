import type { ReactNode } from "react";

export function AuthCard({
    children,
    description,
    footer,
    title,
}: {
    readonly children: ReactNode;
    readonly description: string;
    readonly footer?: ReactNode;
    readonly title: string;
}) {
    return (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_12px_32px_-12px_rgba(15,23,42,0.18)] sm:p-8 dark:border-slate-800 dark:bg-slate-900">
            <div>
                <h1 className="text-2xl leading-8 font-semibold tracking-[-0.025em] text-slate-950 dark:text-slate-50">
                    {title}
                </h1>
                <p className="mt-1.5 text-[13px] leading-5 text-slate-500 dark:text-slate-400">
                    {description}
                </p>
            </div>
            <div className="mt-6">{children}</div>
            {footer === undefined ? null : (
                <div className="mt-6 border-t border-slate-200 pt-4 text-[12px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    {footer}
                </div>
            )}
        </section>
    );
}
