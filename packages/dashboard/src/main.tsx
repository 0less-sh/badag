import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import "@xyflow/react/style.css";
import "./styles.css";

import { queryClient } from "./query-client.ts";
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
