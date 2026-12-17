# Dashboard is a separate static SPA package served by the host Worker

**Status**: Accepted. Supersedes [ADR 0019](0019-dashboard-is-a-static-spa.md).

## Context

`@badag/runtime` is headless: it supplies the Worker handler, Durable Object
exports, D1 access, and an oRPC/REST contract under `/api`. The dashboard was
removed when the runtime went headless, and the starter Worker now owns its
static assets.

A dashboard should ship again without putting browser code, UI build tooling,
or framework dependencies into `@badag/runtime`. It needs no server-rendered
data: everything it shows is already available through the contract and the run
event WebSocket.

## Decision

- Ship `@badag/dashboard` as a separate package: a React 19 + Vite static SPA.
- Use Tailwind CSS for styling, TanStack Router for routing, TanStack Query
  through `@orpc/tanstack-query` for server state, TanStack Table for the runs
  and nodes tables, and `@xyflow/react` for the DAG view.
- Keep the data path typed and thin: the oRPC RPC client comes from
  `@badag/runtime/contract`, the run event stream stays on the existing WebSocket
  protocol, and no dashboard-specific server endpoint is added.
- Do not add UI entries, dependencies, assets bindings, or build steps to
  `@badag/runtime`.
- Export a host Vite plugin `@badag/dashboard/vite`. It serves the prebuilt
  `dist/app` files at the host root in dev, emits them into the client
  environment's asset output during build, and leaves `/api/*` and Vite
  internals untouched.
- The host owns static asset routing: `runWorkerFirst` for `/api/*`, and
  `notFoundHandling: "single-page-application"` for client routes.
- The dashboard talks to the existing REST endpoints and the run WebSocket; no
  dashboard-specific server endpoint is added.

## Consequences

- The runtime Worker bundle and dependency graph are unchanged for API-only
  hosts.
- The dashboard build must exist before the host dev server or build starts;
  workspace dependency ordering handles recursive builds, and the playground's
  `dev` script builds it first.
- The dashboard source and runtime contract are released from the same
  repository; the browser is a pure static bundle with no server runtime, and
  its third-party libraries stay out of the Worker bundle.
- The dashboard stack carries more browser code than a minimal hand-rolled SPA;
  that is an accepted tradeoff for the requested component, routing, data, and
  graph libraries.
- `/api` is reserved by the runtime; the dashboard owns the remaining paths of
  the host root unless the host supplies its own client entry.
- Live run detail uses the existing `/api/runs/{id}/events` stream; list views
  poll only while an active run exists.

## Considered options

- **Embed UI source or assets in `@badag/runtime`.** Rejected: clutters a
  backend package, couples releases, and makes API-only hosts pay for UI
  dependencies and build complexity.
- **SSR framework inside the Worker.** Rejected in ADR 0019 and again here:
  there is no server-rendered data, and it adds Worker bundle size, CPU, and
  runtime surface for no benefit.
- **Deploy the dashboard as a separate app.** Rejected for the default
  experience: it adds CORS/preflight, cross-origin WebSockets, a second deploy,
  and contract version skew. Revisit if one dashboard must manage multiple
  runtimes or use independent auth.
- **Iframe or remote-hosted dashboard.** Rejected: cross-origin, auth, and
  layout coupling for no benefit.

## Revisit triggers

- One dashboard must manage multiple runtimes, or auth is separated from the
  host Worker.
-- The dashboard bundle size becomes a measured problem; route-level code
  splitting is the next step.
- A host needs the dashboard below a non-root path or alongside its own client
  app; the plugin's client ownership and base path would need to become
  configurable.
