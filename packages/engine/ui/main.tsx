// oxlint-disable shadcn/no-unknown-classes -- The engine dashboard uses plain CSS, not Tailwind.
import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";

import { api } from "./api.ts";
import type {
    DagSummary,
    EventRecord,
    NodeRecord,
    RunDetail,
    RunRecord,
} from "./types.ts";

type View =
    | { readonly type: "dags" }
    | { readonly type: "runs" }
    | { readonly type: "run"; readonly id: number };

const STATUS_CLASS = new Map<string, string>([
    ["cancelled", "badge badge-muted"],
    ["failed", "badge badge-danger"],
    ["pending", "badge badge-muted"],
    ["running", "badge badge-live"],
    ["skipped", "badge badge-muted"],
    ["succeeded", "badge badge-success"],
]);

const statusClass = (status: string): string =>
    STATUS_CLASS.get(status) ?? "badge badge-muted";

const formatTime = (value: string | number | null | undefined): string => {
    if (value === null || value === undefined || value === "") {
        return "—";
    }

    const date = new Date(value);

    return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString();
};

const duration = (run: RunRecord): string => {
    if (run.startedAt === null || run.finishedAt === null) {
        return "—";
    }

    const started = new Date(run.startedAt).getTime();
    const finished = new Date(run.finishedAt).getTime();

    if (Number.isNaN(started) || Number.isNaN(finished)) {
        return "—";
    }

    const seconds = Math.max(0, Math.round((finished - started) / 1000));

    return `${seconds}s`;
};

// oxlint-disable-next-line anti-slop/no-unknown-parameters -- display of an API value.
const preview = (value: unknown): string => {
    if (value === undefined || value === null) {
        return "—";
    }

    try {
        const text = JSON.stringify(value);

        return text.length > 120 ? `${text.slice(0, 117)}...` : text;
    } catch {
        return String(value);
    }
};

function StatusBadge({ status }: { readonly status: string }) {
    return <span className={statusClass(status)}>{status}</span>;
}

function EmptyState({ children }: { readonly children: ReactNode }) {
    return <p className="empty">{children}</p>;
}

function ErrorBanner({ message }: { readonly message: string | null }) {
    if (message === null) {
        return null;
    }

    return (
        <div className="banner banner-error" role="alert">
            {message}
        </div>
    );
}

function DagList({
    dags,
    busyKey,
    onRun,
}: {
    readonly dags: readonly DagSummary[];
    readonly busyKey: string | null;
    readonly onRun: (key: string) => void;
}) {
    if (dags.length === 0) {
        return <EmptyState>No DAGs are registered in this Worker.</EmptyState>;
    }

    return (
        <div className="dag-grid">
            {dags.map((dag) => (
                <article className="card" key={dag.key}>
                    <div className="card-head">
                        <div>
                            <h2>{dag.key}</h2>
                            <p>{dag.description || "No description"}</p>
                        </div>
                        <button
                            className="button button-primary"
                            disabled={busyKey === dag.key}
                            onClick={() => onRun(dag.key)}
                            type="button"
                        >
                            {busyKey === dag.key ? "Starting..." : "Run now"}
                        </button>
                    </div>
                    <dl className="meta">
                        <div>
                            <dt>Revision</dt>
                            <dd>
                                <code>{dag.revision}</code>
                            </dd>
                        </div>
                        <div>
                            <dt>Graph</dt>
                            <dd>
                                {dag.nodes} nodes · {dag.edges} edges
                            </dd>
                        </div>
                        <div>
                            <dt>Schedule</dt>
                            <dd>
                                {dag.schedule === undefined
                                    ? "manual"
                                    : preview(dag.schedule)}
                            </dd>
                        </div>
                        <div>
                            <dt>Findings</dt>
                            <dd>{dag.findings.length}</dd>
                        </div>
                    </dl>
                </article>
            ))}
        </div>
    );
}

function RunTable({
    runs,
    onOpen,
}: {
    readonly runs: readonly RunRecord[];
    readonly onOpen: (id: number) => void;
}) {
    if (runs.length === 0) {
        return (
            <EmptyState>
                No runs yet. Start a DAG from the DAGs view.
            </EmptyState>
        );
    }

    return (
        <div className="table-wrap">
            <table>
                <thead>
                    <tr>
                        <th>Run</th>
                        <th>DAG</th>
                        <th>Status</th>
                        <th>Trigger</th>
                        <th>Started</th>
                        <th>Duration</th>
                    </tr>
                </thead>
                <tbody>
                    {runs.map((run) => (
                        <tr key={run.id}>
                            <td>
                                <button
                                    className="link"
                                    onClick={() => onOpen(run.id)}
                                    type="button"
                                >
                                    #{run.id}
                                </button>
                            </td>
                            <td>
                                <code>{run.dagKey}</code>
                            </td>
                            <td>
                                <StatusBadge status={run.status} />
                            </td>
                            <td>{run.triggerType}</td>
                            <td>{formatTime(run.startedAt)}</td>
                            <td>{duration(run)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

function RunDetailView({
    detail,
    onBack,
    onCancel,
    busy,
}: {
    readonly detail: RunDetail | null;
    readonly onBack: () => void;
    readonly onCancel: () => void;
    readonly busy: boolean;
}) {
    if (detail === null) {
        return <EmptyState>Loading run...</EmptyState>;
    }

    const { run, workflow } = detail;
    const nodes = workflow?.nodes ?? [];
    const events = workflow?.events ?? [];

    return (
        <section className="detail">
            <div className="detail-head">
                <div>
                    <button
                        className="link back"
                        onClick={onBack}
                        type="button"
                    >
                        ← All runs
                    </button>
                    <h2>
                        Run #{run.id} · {run.dagKey}
                    </h2>
                    <p>
                        <StatusBadge status={run.status} /> started{" "}
                        {formatTime(run.startedAt)} · {duration(run)}
                    </p>
                </div>
                {run.status === "running" ? (
                    <button
                        className="button button-danger"
                        disabled={busy}
                        onClick={onCancel}
                        type="button"
                    >
                        {busy ? "Cancelling..." : "Cancel run"}
                    </button>
                ) : null}
            </div>

            {run.error === null ? null : (
                <div className="banner banner-error" role="alert">
                    {run.error}
                </div>
            )}

            <div className="panel">
                <h3>Nodes</h3>
                {nodes.length === 0 ? (
                    <EmptyState>No node state recorded yet.</EmptyState>
                ) : (
                    <div className="table-wrap">
                        <table>
                            <thead>
                                <tr>
                                    <th>Node</th>
                                    <th>Status</th>
                                    <th>Output</th>
                                    <th>Error</th>
                                </tr>
                            </thead>
                            <tbody>
                                {nodes.map((node: NodeRecord) => (
                                    <tr key={node.key}>
                                        <td>
                                            <code>{node.key}</code>
                                        </td>
                                        <td>
                                            <StatusBadge status={node.status} />
                                        </td>
                                        <td>
                                            <code>{preview(node.output)}</code>
                                        </td>
                                        <td>{node.error ?? "—"}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            <div className="panel">
                <h3>Event log</h3>
                {events.length === 0 ? (
                    <EmptyState>No events recorded yet.</EmptyState>
                ) : (
                    <ol className="events">
                        {events.map((event: EventRecord, index) => (
                            <li key={event.id ?? `${event.type}-${index}`}>
                                <time>{formatTime(event.createdAt)}</time>
                                <code>{event.type}</code>
                                <span>{event.message}</span>
                            </li>
                        ))}
                    </ol>
                )}
            </div>
        </section>
    );
}

export function App() {
    const [view, setView] = useState<View>({ type: "dags" });
    const [dags, setDags] = useState<readonly DagSummary[]>([]);
    const [runs, setRuns] = useState<readonly RunRecord[]>([]);
    const [detail, setDetail] = useState<RunDetail | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [busyKey, setBusyKey] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const loadDags = useCallback(async () => {
        setDags(await api.get<readonly DagSummary[]>("/api/dags"));
    }, []);

    const loadRuns = useCallback(async () => {
        setRuns(await api.get<readonly RunRecord[]>("/api/runs"));
    }, []);

    useEffect(() => {
        void (async () => {
            try {
                await Promise.all([loadDags(), loadRuns()]);
            } catch (error_) {
                setError(
                    error_ instanceof Error ? error_.message : String(error_)
                );
            }
        })();
    }, [loadRuns, loadDags]);

    useEffect(() => {
        if (view.type !== "run") {
            return;
        }

        let cancelled = false;
        let timer: number | undefined;

        const load = async () => {
            try {
                const next = await api.get<RunDetail>(`/api/runs/${view.id}`);

                if (cancelled) {
                    return;
                }

                setDetail(next);

                if (next.run.status === "running") {
                    timer = window.setTimeout(load, 1500);
                }
            } catch (error_) {
                if (!cancelled) {
                    setError(
                        error_ instanceof Error
                            ? error_.message
                            : String(error_)
                    );
                }
            }
        };

        void load();

        return () => {
            cancelled = true;

            if (timer !== undefined) {
                window.clearTimeout(timer);
            }
        };
    }, [view]);

    const openRun = (id: number) => {
        setDetail(null);
        setError(null);
        setView({ id, type: "run" });
    };

    const startRun = async (key: string) => {
        setBusyKey(key);
        setError(null);

        try {
            const created = await api.post<RunDetail>(
                `/api/dags/${encodeURIComponent(key)}/runs`,
                {}
            );

            await loadRuns();
            openRun(created.run.id);
        } catch (error_) {
            setError(error_ instanceof Error ? error_.message : String(error_));
        }

        setBusyKey(null);
    };

    const cancelRun = async () => {
        if (view.type !== "run") {
            return;
        }

        setBusy(true);
        setError(null);

        try {
            await api.post<RunDetail>(`/api/runs/${view.id}/cancel`);
            setDetail(await api.get<RunDetail>(`/api/runs/${view.id}`));
            await loadRuns();
        } catch (error_) {
            setError(error_ instanceof Error ? error_.message : String(error_));
        }

        setBusy(false);
    };

    const refresh = async () => {
        setError(null);

        try {
            await Promise.all([loadDags(), loadRuns()]);

            if (view.type === "run") {
                setDetail(await api.get<RunDetail>(`/api/runs/${view.id}`));
            }
        } catch (error_) {
            setError(error_ instanceof Error ? error_.message : String(error_));
        }
    };

    return (
        <div className="shell">
            <header className="topbar">
                <div>
                    <strong>Badag</strong>
                    <span className="tagline">DAG engine</span>
                </div>
                <nav aria-label="Main">
                    <button
                        className={view.type === "dags" ? "nav active" : "nav"}
                        onClick={() => setView({ type: "dags" })}
                        type="button"
                    >
                        DAGs
                    </button>
                    <button
                        className={view.type === "runs" ? "nav active" : "nav"}
                        onClick={() => setView({ type: "runs" })}
                        type="button"
                    >
                        Runs
                    </button>
                    <button className="nav" onClick={refresh} type="button">
                        Refresh
                    </button>
                </nav>
            </header>

            <main>
                <ErrorBanner message={error} />

                {view.type === "dags" ? (
                    <section>
                        <div className="section-head">
                            <div>
                                <h1>Registered DAGs</h1>
                                <p>
                                    Every DAG compiled into this Worker is
                                    runnable here.
                                </p>
                            </div>
                        </div>
                        <DagList
                            busyKey={busyKey}
                            dags={dags}
                            onRun={(key) => {
                                // oxlint-disable-next-line eslint/no-void -- fire-and-forget handler.
                                void startRun(key);
                            }}
                        />
                    </section>
                ) : null}

                {view.type === "runs" ? (
                    <section>
                        <div className="section-head">
                            <div>
                                <h1>Runs</h1>
                                <p>Latest 50 runs from the main catalog.</p>
                            </div>
                        </div>
                        <RunTable onOpen={openRun} runs={runs} />
                    </section>
                ) : null}

                {view.type === "run" ? (
                    <RunDetailView
                        busy={busy}
                        detail={detail}
                        onBack={() => setView({ type: "runs" })}
                        onCancel={() => {
                            // oxlint-disable-next-line eslint/no-void -- fire-and-forget handler.
                            void cancelRun();
                        }}
                    />
                ) : null}
            </main>
        </div>
    );
}
