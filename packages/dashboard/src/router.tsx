import type { QueryClient } from "@tanstack/react-query";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
    createLazyRoute,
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

function NotFoundView() {
    return (
        <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center px-4">
            <p className="text-muted-ink font-mono text-[10px] font-semibold tracking-[0.1em] uppercase">
                404
            </p>
            <h1 className="text-ink mt-1.5 text-2xl leading-8 font-extrabold tracking-[-0.02em] [font-stretch:125%]">
                Page not found
            </h1>
            <p className="text-muted-ink mt-2 text-[13px]">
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
            <p className="text-muted-ink font-mono text-[10px] font-semibold tracking-[0.1em] uppercase">
                Authentication
            </p>
            <h1 className="text-ink mt-1.5 text-2xl leading-8 font-extrabold tracking-[-0.02em] [font-stretch:125%]">
                Could not load Badag
            </h1>
            <ErrorBanner
                message={error instanceof Error ? error.message : String(error)}
            />
            <p className="text-muted-ink mt-2 text-[13px]">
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
        <div className="bg-paper text-ink flex min-h-dvh flex-col">
            <header className="flex items-center justify-between px-4 py-4 sm:px-6">
                <Link
                    className="focus-visible:outline-accent flex items-center gap-2.5 no-underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4"
                    to="/"
                >
                    <BrandMark />
                    <strong className="text-ink text-sm leading-5 font-semibold tracking-[-0.01em]">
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
        <div className="bg-paper text-ink flex min-h-dvh">
            <aside className="border-line bg-surface/90 sticky top-0 z-20 flex h-dvh w-52 shrink-0 flex-col border-r backdrop-blur">
                <Link
                    className="focus-visible:outline-accent flex items-center gap-2.5 px-4 py-4 no-underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4"
                    to="/"
                >
                    <BrandMark />
                    <span className="flex min-w-0 flex-col">
                        <strong className="text-ink text-sm leading-5 font-semibold tracking-[-0.01em]">
                            Badag
                        </strong>
                        <span className="text-muted-ink font-mono text-[10px] leading-4 font-medium">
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
                <div className="border-line flex flex-col gap-2 border-t px-3 py-3">
                    {statusQuery.data?.user === null ||
                    statusQuery.data?.user === undefined ? null : (
                        <p
                            className="text-muted-ink truncate text-[11px] font-medium"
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
                            className="text-status-failed-ink text-[11px]"
                            role="alert"
                        >
                            {signOutError}
                        </p>
                    )}
                </div>
                <div className="border-line flex items-center justify-between border-t px-3 py-3">
                    <span className="text-muted-ink text-[11px] font-medium">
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
    getParentRoute: () => authLayoutRoute,
    path: "/auth/setup",
});

const loginRoute = createRoute({
    getParentRoute: () => authLayoutRoute,
    path: "/auth/login",
});

const dashboardLayoutRoute = createRoute({
    component: DashboardLayout,
    getParentRoute: () => rootRoute,
    id: "dashboard-layout",
});

const dagsRoute = createRoute({
    getParentRoute: () => dashboardLayoutRoute,
    path: "/",
});

const dagDetailRoute = createRoute({
    getParentRoute: () => dashboardLayoutRoute,
    path: "/dags/$key",
});

const scheduledRoute = createRoute({
    getParentRoute: () => dashboardLayoutRoute,
    path: "/scheduled",
});

const runsRoute = createRoute({
    getParentRoute: () => dashboardLayoutRoute,
    path: "/runs",
});

const runDetailRoute = createRoute({
    getParentRoute: () => dashboardLayoutRoute,
    path: "/runs/$id",
});

setupRoute.lazy(async () => {
    const { AuthSetupView } = await import("./views/auth-setup.tsx");

    return createLazyRoute(setupRoute.id)({
        component: AuthSetupView,
    });
});

loginRoute.lazy(async () => {
    const { AuthLoginView } = await import("./views/auth-login.tsx");

    return createLazyRoute(loginRoute.id)({
        component: AuthLoginView,
    });
});

dagsRoute.lazy(async () => {
    const { DagListView } = await import("./views/dag-list.tsx");

    return createLazyRoute(dagsRoute.id)({
        component: DagListView,
    });
});

dagDetailRoute.lazy(async () => {
    const { DagDetailView } = await import("./views/dag-detail.tsx");

    return createLazyRoute(dagDetailRoute.id)({
        component: () => {
            const { key } = dagDetailRoute.useParams();

            return <DagDetailView dagKey={key} />;
        },
    });
});

scheduledRoute.lazy(async () => {
    const { ScheduledListView } = await import("./views/scheduled-list.tsx");

    return createLazyRoute(scheduledRoute.id)({
        component: ScheduledListView,
    });
});

runsRoute.lazy(async () => {
    const { RunsListView } = await import("./views/runs-list.tsx");

    return createLazyRoute(runsRoute.id)({
        component: RunsListView,
    });
});

runDetailRoute.lazy(async () => {
    const { RunDetailView } = await import("./views/run-detail.tsx");

    return createLazyRoute(runDetailRoute.id)({
        component: () => {
            const { id } = runDetailRoute.useParams();
            const runId = Number(id);

            if (!Number.isSafeInteger(runId)) {
                return <NotFoundView />;
            }

            return <RunDetailView runId={runId} />;
        },
    });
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
