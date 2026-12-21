import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
    createMemoryHistory,
    createRootRoute,
    createRouter,
    RouterProvider,
} from "@tanstack/react-router";
import { render } from "@testing-library/react";
import type { ReactNode } from "react";

export const renderWithRouter = (ui: ReactNode, initialPath = "/") => {
    const router = createRouter({
        history: createMemoryHistory({ initialEntries: [initialPath] }),
        routeTree: createRootRoute({
            component: () => ui,
        }),
    });

    return render(
        <QueryClientProvider client={new QueryClient()}>
            <RouterProvider router={router} />
        </QueryClientProvider>
    );
};
