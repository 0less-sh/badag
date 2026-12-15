# @badag/dashboard

Optional, lightweight React dashboard for a Badag engine Worker. It is a static single-page app: DAG catalog, DAG graph and details, recent runs, and live run detail over the engine's WebSocket event stream.

The dashboard never runs in the Worker. It talks to the engine's existing `/api` oRPC endpoints and `/api/runs/{id}/events` socket, and the host Worker serves the built files as static assets.

## Stack

- React 19 + Vite SPA, no SSR
- Tailwind CSS for styling
- TanStack Router for client routes
- TanStack Query + `@orpc/tanstack-query` over the typed oRPC client from `@badag/engine/contract`
- TanStack Table for the runs and nodes tables
- `@xyflow/react` for the DAG graph view
- Native `WebSocket` for the existing `/api/runs/{id}/events` stream
- Light and dark themes: follows the system preference first, then toggles in the top bar and persists in `localStorage`

## Development

```sh
pnpm --filter @badag/dashboard dev
```

The standalone dev server runs on `http://localhost:5174` and proxies `/api` (including WebSockets) to a host running on `http://localhost:5173`. Override the target with `BADAG_API_ORIGIN`.

```sh
pnpm --filter @badag/dashboard build
```

Builds the SPA into `dist/app` and the host plugin into `dist/plugin`.

## Host integration

Add the dashboard to the host package and put the plugin before the Cloudflare Vite plugin:

```ts
import { badagDashboard } from "@badag/dashboard/vite";
// vite.config.ts
import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite-plus";

export default defineConfig({
    plugins: [badagDashboard(), cloudflare()],
});
```

Declare static assets routing in the host config so `/api/*` reaches the Worker and client routes fall back to the SPA shell:

```ts
// cloudflare.config.ts
worker: {
    ...badagWorker({ entrypoint, mode, name: "my-worker" }),
    assets: {
        notFoundHandling: "single-page-application",
        runWorkerFirst: ["/api/*"],
    },
},
```

The plugin only takes ownership of the client build when the host has no `index.html` or configured client input. Build the dashboard before the host `dev` or `build`; the workspace dependency order from `pnpm run build` does this automatically, and the playground's `dev` script builds it first.

## Routes

| Path         | View                                          |
| ------------ | --------------------------------------------- |
| `/`          | DAG list and run-now action                   |
| `/dags/:key` | DAG metadata, graph, and run-now action       |
| `/runs`      | Recent runs                                   |
| `/runs/:id`  | Live run status, nodes, event log, and cancel |
