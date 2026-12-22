import type { QueryClient } from "@tanstack/react-query";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
    createRootRouteWithContext,
    createRoute,
    createRouter,
    Link,
    Outlet,
    redirect,
    useRouter,
} from "@tanstack/react-router";
import type { ErrorComponentProps } from "@tanstack/react-router";
import { Button } from "@ui-sdk/react/button";
import { useState } from "react";

import { BrandMark } from "./components/brand-mark.tsx";
import {
    LINK_CLASS,
    NAV_ACTIVE_CLASS,
    NAV_INACTIVE_CLASS,
    NAV_LINK_CLASS,
} from "./components/constants.ts";
import { ThemeToggle } from "./components/theme-toggle.tsx";
import { ErrorBanner } from "./components/ui.tsx";
import {
    authStatusQueryOptions,
    resolveAuthRedirect,
    signOutAccount,
} from "./lib/auth.ts";
import { errorMessage } from "./lib/format.ts";
import { queryClient } from "./lib/query-client.ts";
import { AuthLoginView } from "./views/auth-login.tsx";
import { AuthSetupView } from "./views/auth-setup.tsx";
import { DagDetailView } from "./views/dag-detail.tsx";
import { DagListView } from "./views/dag-list.tsx";
import { RunDetailView } from "./views/run-detail.tsx";
import { RunsListView } from "./views/runs-list.tsx";
import { ScheduledListView } from "./views/scheduled-list.tsx";

function NotFoundView() {
    return (
        <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center px-4">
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
        </main>
    );
}

function RootErrorView({ error }: { readonly error: unknown }) {
    return (
        <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center px-4">
            <p className="text-[10px] font-semibold tracking-[0.08em] text-slate-500 uppercase dark:text-slate-400">
                Authentication
            </p>
            <h1 className="mt-1.5 text-2xl leading-8 font-semibold tracking-[-0.025em] text-slate-950 dark:text-slate-50">
                Could not load Badag
            </h1>
            <ErrorBanner
                message={error instanceof Error ? error.message : String(error)}
            />
            <p className="mt-2 text-[13px] text-slate-500 dark:text-slate-400">
                Check that BETTER_AUTH_SECRET and BADAG_SETUP_KEY are
                configured, then reload the page.
            </p>
        </main>
    );
}

function RootOutlet() {
    return <Outlet />;
}

function AuthLayout() {
    return (
        <div className="flex min-h-dvh flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
            <header className="flex items-center justify-between px-4 py-4 sm:px-6">
                <Link
                    className="flex items-center gap-2.5 no-underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600"
                    to="/"
                >
                    <BrandMark />
                    <strong className="text-sm leading-5 font-semibold tracking-[-0.01em] text-slate-950 dark:text-slate-50">
                        Badag
                    </strong>
                </Link>
                <ThemeToggle />
            </header>
            <main className="flex flex-1 items-center justify-center px-4 pt-2 pb-16 sm:px-6">
                <div className="w-full max-w-sm">
                    <Outlet />
                </div>
            </main>
        </div>
    );
}

function DashboardLayout() {
    const router = useRouter();
    const client = useQueryClient();
    const statusQuery = useQuery(authStatusQueryOptions());
    const [signingOut, setSigningOut] = useState(false);
    const [signOutError, setSignOutError] = useState<string | null>(null);

    const signOut = async () => {
        if (signingOut) {
            return;
        }

        setSigningOut(true);
        setSignOutError(null);

        try {
            await signOutAccount();
            client.clear();
            await router.invalidate();
        } catch (error) {
            setSignOutError(
                error instanceof Error ? errorMessage(error) : String(error)
            );
        } finally {
            setSigningOut(false);
        }
    };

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
                <div className="flex flex-col gap-2 border-t border-slate-200 px-3 py-3 dark:border-slate-800">
                    {statusQuery.data?.user === null ||
                    statusQuery.data?.user === undefined ? null : (
                        <p
                            className="truncate text-[11px] font-medium text-slate-600 dark:text-slate-300"
                            title={statusQuery.data.user.email}
                        >
                            {statusQuery.data.user.email}
                        </p>
                    )}
                    <Button
                        aria-label="Sign out"
                        disabled={signingOut}
                        onClick={signOut}
                    >
                        {signingOut ? "Signing out..." : "Sign out"}
                    </Button>
                    {signOutError === null ? null : (
                        <p
                            className="text-[11px] text-red-700 dark:text-red-300"
                            role="alert"
                        >
                            {signOutError}
                        </p>
                    )}
                </div>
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
    const { key } = dagDetailRoute.useParams();

    return <DagDetailView dagKey={key} />;
}

function RunDetailRoute() {
    const { id } = runDetailRoute.useParams();
    const runId = Number(id);

    if (!Number.isSafeInteger(runId)) {
        return <NotFoundView />;
    }

    return <RunDetailView runId={runId} />;
}

interface RouterContext {
    readonly queryClient: QueryClient;
}

const rootRoute = createRootRouteWithContext<RouterContext>()({
    beforeLoad: async ({ context, location }) => {
        const authStatus = await context.queryClient.ensureQueryData(
            authStatusQueryOptions()
        );

        const target = resolveAuthRedirect(authStatus, location.pathname);

        if (target !== null) {
            throw redirect({ to: target });
        }

        return { authStatus };
    },
    component: RootOutlet,
    errorComponent: ({ error }: ErrorComponentProps) => (
        <RootErrorView error={error} />
    ),
    notFoundComponent: NotFoundView,
});

const authLayoutRoute = createRoute({
    component: AuthLayout,
    getParentRoute: () => rootRoute,
    id: "auth-layout",
});

const setupRoute = createRoute({
    component: AuthSetupView,
    getParentRoute: () => authLayoutRoute,
    path: "/auth/setup",
});

const loginRoute = createRoute({
    component: AuthLoginView,
    getParentRoute: () => authLayoutRoute,
    path: "/auth/login",
});

const dashboardLayoutRoute = createRoute({
    component: DashboardLayout,
    getParentRoute: () => rootRoute,
    id: "dashboard-layout",
});

const dagsRoute = createRoute({
    component: DagListView,
    getParentRoute: () => dashboardLayoutRoute,
    path: "/",
});

const dagDetailRoute = createRoute({
    component: DagDetailRoute,
    getParentRoute: () => dashboardLayoutRoute,
    path: "/dags/$key",
});

const scheduledRoute = createRoute({
    component: ScheduledListView,
    getParentRoute: () => dashboardLayoutRoute,
    path: "/scheduled",
});

const runsRoute = createRoute({
    component: RunsListView,
    getParentRoute: () => dashboardLayoutRoute,
    path: "/runs",
});

const runDetailRoute = createRoute({
    component: RunDetailRoute,
    getParentRoute: () => dashboardLayoutRoute,
    path: "/runs/$id",
});

const routeTree = rootRoute.addChildren([
    authLayoutRoute.addChildren([setupRoute, loginRoute]),
    dashboardLayoutRoute.addChildren([
        dagsRoute,
        dagDetailRoute,
        scheduledRoute,
        runsRoute,
        runDetailRoute,
    ]),
]);

export const router = createRouter({
    context: { queryClient },
    defaultPreload: "intent",
    routeTree,
});

declare module "@tanstack/react-router" {
    interface Register {
        router: typeof router;
    }
}
