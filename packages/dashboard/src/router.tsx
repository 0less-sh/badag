import {
    createRootRoute,
    createRoute,
    createRouter,
    Link,
    Outlet,
    useParams,
} from "@tanstack/react-router";

import { ThemeToggle } from "./components/theme-toggle.tsx";
import { LINK_CLASS } from "./components/ui.tsx";
import { DagDetailView } from "./views/dag-detail.tsx";
import { DagListView } from "./views/dag-list.tsx";
import { RunDetailView } from "./views/run-detail.tsx";
import { RunsListView } from "./views/runs-list.tsx";
import { ScheduledListView } from "./views/scheduled-list.tsx";

const NAV_LINK_CLASS =
    "inline-flex items-center rounded-md px-3 py-1.5 text-[13px] font-medium no-underline transition-colors";

const NAV_ACTIVE_CLASS =
    "bg-slate-100 text-slate-950 dark:bg-slate-800 dark:text-slate-50";

const NAV_INACTIVE_CLASS =
    "text-slate-600 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100";

function BrandMark() {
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

function NotFoundView() {
    return (
        <section>
            <p className="text-[10px] font-semibold tracking-[0.08em] text-slate-500 uppercase dark:text-slate-400">
                404
            </p>
            <h1 className="mt-1.5 text-2xl leading-8 font-semibold tracking-[-0.025em] text-slate-950 dark:text-slate-50">
                Page not found
            </h1>
            <p className="mt-2 text-[13px] text-slate-500 dark:text-slate-400">
                That page does not exist.{" "}
                <Link className={LINK_CLASS} to="/">
                    Back to DAG catalog
                </Link>
            </p>
        </section>
    );
}

function RootLayout() {
    return (
        <div className="min-h-dvh bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
            <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-slate-950/90">
                <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
                    <div className="flex h-full items-center gap-6">
                        <Link
                            className="flex items-center gap-2.5 rounded-md no-underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600"
                            to="/"
                        >
                            <BrandMark />
                            <span className="flex items-baseline gap-2">
                                <strong className="text-sm font-semibold tracking-[-0.01em] text-slate-950 dark:text-slate-50">
                                    Badag
                                </strong>
                                <span className="hidden border-l border-slate-200 pl-2 text-[11px] font-medium text-slate-500 sm:inline dark:border-slate-700 dark:text-slate-400">
                                    DAG Runtime
                                </span>
                            </span>
                        </Link>
                        <nav
                            aria-label="Main"
                            className="flex items-center gap-1"
                        >
                            <Link
                                activeOptions={{ exact: true }}
                                activeProps={{ className: NAV_ACTIVE_CLASS }}
                                className={NAV_LINK_CLASS}
                                inactiveProps={{
                                    className: NAV_INACTIVE_CLASS,
                                }}
                                to="/"
                            >
                                DAGs
                            </Link>
                            <Link
                                activeProps={{ className: NAV_ACTIVE_CLASS }}
                                className={NAV_LINK_CLASS}
                                inactiveProps={{
                                    className: NAV_INACTIVE_CLASS,
                                }}
                                to="/scheduled"
                            >
                                Schedules
                            </Link>
                            <Link
                                activeProps={{ className: NAV_ACTIVE_CLASS }}
                                className={NAV_LINK_CLASS}
                                inactiveProps={{
                                    className: NAV_INACTIVE_CLASS,
                                }}
                                to="/runs"
                            >
                                Runs
                            </Link>
                        </nav>
                    </div>
                    <ThemeToggle />
                </div>
            </header>
            <main className="mx-auto w-full max-w-7xl px-4 py-8 pb-16 sm:px-6">
                <Outlet />
            </main>
        </div>
    );
}

function DagDetailRoute() {
    const { key } = useParams({ from: "/dags/$key" });

    return <DagDetailView dagKey={key} />;
}

function RunDetailRoute() {
    const { id } = useParams({ from: "/runs/$id" });
    const runId = Number(id);

    if (!Number.isSafeInteger(runId)) {
        return <NotFoundView />;
    }

    return <RunDetailView runId={runId} />;
}

const rootRoute = createRootRoute({
    component: RootLayout,
    notFoundComponent: NotFoundView,
});

const dagsRoute = createRoute({
    component: DagListView,
    getParentRoute: () => rootRoute,
    path: "/",
});

const dagDetailRoute = createRoute({
    component: DagDetailRoute,
    getParentRoute: () => rootRoute,
    path: "/dags/$key",
});

const scheduledRoute = createRoute({
    component: ScheduledListView,
    getParentRoute: () => rootRoute,
    path: "/scheduled",
});

const runsRoute = createRoute({
    component: RunsListView,
    getParentRoute: () => rootRoute,
    path: "/runs",
});

const runDetailRoute = createRoute({
    component: RunDetailRoute,
    getParentRoute: () => rootRoute,
    path: "/runs/$id",
});

const routeTree = rootRoute.addChildren([
    dagsRoute,
    dagDetailRoute,
    scheduledRoute,
    runsRoute,
    runDetailRoute,
]);

export const router = createRouter({
    defaultPreload: "intent",
    routeTree,
});

declare module "@tanstack/react-router" {
    interface Register {
        router: typeof router;
    }
}
