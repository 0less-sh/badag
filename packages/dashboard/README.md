# @badag/dashboard

Optional lightweight React dashboard for a Badag runtime Worker: DAG catalog, graph view, recent runs, live run detail over the runtime event stream, and first-run setup/login pages. It is a static SPA, never runs in the Worker, and talks to the runtime's `/api` endpoints and `/api/runs/{id}/events` WebSocket.

## Installation

Private package; bundled into `@badag/vite` and not published directly. Install the host plugin to use it:

| Package manager | Command |
| --- | --- |
| vp | `vp add @badag/vite` |
| npm | `npm install @badag/vite` |
| pnpm | `pnpm add @badag/vite` |
| yarn | `yarn add @badag/vite` |
| bun | `bun add @badag/vite` |

## Usage

Add `badag()` to the host Vite config before the Cloudflare plugin:

```ts
// vite.config.ts
import { badag } from "@badag/vite";
import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite-plus";

export default defineConfig({
    plugins: [badag(), cloudflare()],
});
```

The host serves the built dashboard as static assets with SPA fallback while `/api/*` routes to the Worker. For standalone development, the dashboard dev server runs on `http://localhost:5174` and proxies `/api` to `http://localhost:5173`; override the target with `BADAG_API_ORIGIN`.

## API

| Path | View |
| --- | --- |
| `/` | DAG list with run and schedule actions |
| `/auth/setup` | First-run administrator setup with setup key, email, and password |
| `/auth/login` | Email and password sign in |
| `/dags/:key` | DAG metadata with run and schedule actions |
| `/scheduled` | Cron schedules with next run time and deletion |
| `/runs` | Recent runs |
| `/runs/:id` | Live run status, nodes, event log, and cancel |

Route guards fetch `/api/auth/status` before rendering: every route redirects to `/auth/setup` until the first account exists, signed-out visitors go to `/auth/login`, and signed-in users are kept out of auth pages. The sidebar shows the current email and signs out.

The dashboard uses the runtime's typed `/api` oRPC client and the `/api/runs/{id}/events` WebSocket stream.

## Contributing

Open an issue or pull request at [get-badag/badag](https://github.com/get-badag/badag). Run `vp install`, `vp check`, and `vp test run` before submitting changes.

## License

Apache-2.0. See [LICENSE](../../LICENSE).
