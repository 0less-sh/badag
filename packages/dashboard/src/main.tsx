import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import "@fontsource-variable/archivo/wdth.css";
import "@fontsource-variable/martian-mono/wdth.css";
import "./styles.css";

import { queryClient } from "./lib/query-client.ts";
import { router } from "./router.tsx";

const rootElement = document.querySelector("#root");

if (rootElement === null) {
    throw new Error("Missing #root element");
}

createRoot(rootElement).render(
    <StrictMode>
        <QueryClientProvider client={queryClient}>
            <RouterProvider router={router} />
        </QueryClientProvider>
    </StrictMode>
);

const loadAgent = (): void => {
    void import("./lib/agent.ts");
};

const scheduleAgent = (): void => {
    if (!("PerformanceObserver" in globalThis)) {
        window.setTimeout(loadAgent, 0);

        return;
    }

    const observer = new PerformanceObserver((list) => {
        if (
            !list
                .getEntries()
                .some((entry) => entry.name === "first-contentful-paint")
        ) {
            return;
        }

        observer.disconnect();
        loadAgent();
    });

    observer.observe({ buffered: true, type: "paint" });
};

scheduleAgent();
