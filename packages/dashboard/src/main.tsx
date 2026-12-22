import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import "@fontsource-variable/archivo/wdth.css";
import "@fontsource-variable/martian-mono/wdth.css";
import "./styles.css";

import "./lib/agent.ts";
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
