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
        <section className="border-line bg-surface rounded-lg border p-6 shadow-[var(--card-shadow)] sm:p-8">
            <div>
                <h1 className="text-ink text-2xl leading-8 font-extrabold tracking-[-0.02em] [font-stretch:125%]">
                    {title}
                </h1>
                <p className="text-muted-ink mt-1.5 text-[13px] leading-5">
                    {description}
                </p>
            </div>
            <div className="mt-6">{children}</div>
            {footer === undefined ? null : (
                <div className="border-line text-muted-ink mt-6 border-t pt-4 text-[12px]">
                    {footer}
                </div>
            )}
        </section>
    );
}
