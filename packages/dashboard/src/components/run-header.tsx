import { Link } from "@tanstack/react-router";

import { CancelRunDialog } from "./cancel-run-dialog.tsx";
import { StatusBadge } from "./status-badge.tsx";
import { PageHeader } from "./ui.tsx";

function LivePill({ connected }: { readonly connected: boolean }) {
    const tone = connected
        ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
        : "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300";

    const dot = connected
        ? "bg-emerald-500 dark:bg-emerald-400"
        : "bg-slate-400 dark:bg-slate-500";

    return (
        <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] leading-4 font-medium ${tone}`}
        >
            <span
                aria-hidden="true"
                className={`size-1.5 rounded-full ${dot}${connected ? " animate-pulse" : ""}`}
            />
            {connected ? "Live" : "Reconnecting..."}
        </span>
    );
}

export function RunHeader({
    connected,
    dagKey,
    description,
    onCancel,
    runId,
    status,
    streamEnabled,
}: {
    readonly connected: boolean;
    readonly dagKey: string;
    readonly description: string | null;
    readonly onCancel: () => Promise<void>;
    readonly runId: number;
    readonly status: string;
    readonly streamEnabled: boolean;
}) {
    return (
        <div>
            <PageHeader
                action={
                    status === "running" ? (
                        <CancelRunDialog onCancel={onCancel} runId={runId} />
                    ) : undefined
                }
                description={description ?? undefined}
                title={
                    <span className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                        <span>Run #{runId}</span>
                        {dagKey === "" ? null : (
                            <Link
                                className="font-mono text-[15px] font-medium text-blue-700 no-underline underline-offset-4 transition-colors hover:text-blue-900 hover:underline dark:text-blue-400 dark:hover:text-blue-300"
                                params={{ key: dagKey }}
                                to="/dags/$key"
                            >
                                {dagKey}
                            </Link>
                        )}
                    </span>
                }
            />
            <div className="mt-3 flex flex-wrap items-center gap-2">
                <StatusBadge status={status} />
                {streamEnabled ? <LivePill connected={connected} /> : null}
            </div>
        </div>
    );
}
