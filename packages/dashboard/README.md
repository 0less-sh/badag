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

Builds the SPA into `dist/app`.

## Host integration

Serve and emit the built dashboard from a host Worker with [`@badag/vite-plugin`](../vite-plugin/README.md):

```ts
// vite.config.ts
import { badag } from "@badag/vite-plugin";
import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite-plus";

export default defineConfig({
    plugins: [badag(), cloudflare()],
});
```

`@badag/vite-plugin` bundles this package's `dist/app` build into its published package and defaults to those assets. Build the dashboard before the host `dev` or `build`; the workspace dependency order from `pnpm run build` does this automatically, and the playground's `dev` script builds it first.

## Routes

| Path         | View                                          |
| ------------ | --------------------------------------------- |
| `/`          | DAG list and run-now action                   |
| `/dags/:key` | DAG metadata, graph, and run-now action       |
| `/runs`      | Recent runs                                   |
| `/runs/:id`  | Live run status, nodes, event log, and cancel |
