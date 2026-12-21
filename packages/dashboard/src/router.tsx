import {
    createRootRoute,
    createRoute,
    createRouter,
    Link,
    Outlet,
    useParams,
} from "@tanstack/react-router";

import {
    LINK_CLASS,
    NAV_ACTIVE_CLASS,
    NAV_INACTIVE_CLASS,
    NAV_LINK_CLASS,
} from "./components/constants.ts";
import { ThemeToggle } from "./components/theme-toggle.tsx";
import { DagDetailView } from "./views/dag-detail.tsx";
import { DagListView } from "./views/dag-list.tsx";
import { RunDetailView } from "./views/run-detail.tsx";
import { RunsListView } from "./views/runs-list.tsx";
import { ScheduledListView } from "./views/scheduled-list.tsx";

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
        <div className="flex min-h-dvh bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
            <aside className="sticky top-0 z-20 flex h-dvh w-52 shrink-0 flex-col border-r border-slate-200 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-slate-900/80">
                <Link
                    className="flex items-center gap-2.5 px-4 py-4 no-underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600"
                    to="/"
                >
                    <BrandMark />
                    <span className="flex min-w-0 flex-col">
                        <strong className="text-sm leading-5 font-semibold tracking-[-0.01em] text-slate-950 dark:text-slate-50">
                            Badag
                        </strong>
                        <span className="text-[10px] leading-4 font-medium text-slate-500 dark:text-slate-400">
                            DAG Runtime
                        </span>
                    </span>
                </Link>
                <nav
                    aria-label="Main"
                    className="flex flex-1 flex-col gap-1 px-2"
                >
                    <Link
                        activeOptions={{ exact: true }}
                        activeProps={{ className: NAV_ACTIVE_CLASS }}
                        className={NAV_LINK_CLASS}
                        inactiveProps={{ className: NAV_INACTIVE_CLASS }}
                        to="/"
                    >
                        DAGs
                    </Link>
                    <Link
                        activeProps={{ className: NAV_ACTIVE_CLASS }}
                        className={NAV_LINK_CLASS}
                        inactiveProps={{ className: NAV_INACTIVE_CLASS }}
                        to="/scheduled"
                    >
                        Schedules
                    </Link>
                    <Link
                        activeProps={{ className: NAV_ACTIVE_CLASS }}
                        className={NAV_LINK_CLASS}
                        inactiveProps={{ className: NAV_INACTIVE_CLASS }}
                        to="/runs"
                    >
                        Runs
                    </Link>
                </nav>
                <div className="flex items-center justify-between border-t border-slate-200 px-3 py-3 dark:border-slate-800">
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Theme
                    </span>
                    <ThemeToggle />
                </div>
            </aside>
            <main className="min-w-0 flex-1">
                <div className="mx-auto w-full max-w-7xl px-4 py-8 pb-16 sm:px-6">
                    <Outlet />
                </div>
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
