# Dashboard is a separate static SPA package served by the host Worker

**Status**: Accepted. Supersedes the earlier SSR dashboard approach (removed). The host plugin lives in `@badag/vite` per [ADR 0021](0021-dashboard-vite-plugin-package.md) and is bundled there per [ADR 0022](0022-private-dashboard-bundled-assets.md).

## Context

`@badag/runtime` is headless: it supplies the Worker handler, Durable Object
exports, D1 access, and an oRPC/REST contract under `/api`. The dashboard needs
no server-rendered data; everything it shows is available through the contract
and the run event WebSocket. Putting browser code, UI build tooling, or
framework dependencies into `@badag/runtime` would burden API-only hosts.

## Decision

- Ship `@badag/dashboard` as a private workspace package: a React 19 + Vite
  static SPA built to `dist/app`.
- Use Tailwind CSS for styling, TanStack Router for routing, TanStack Query
  through `@orpc/tanstack-query` for server state, TanStack Table for the runs
  and nodes tables, and `@ui-sdk/react` for components. The DAG detail view
  currently shows metadata (revision, node and edge counts); it has no graph
  canvas.
- Keep the data path typed and thin: the oRPC client comes from
  `@badag/runtime/contract`, the run event stream stays on the existing
  WebSocket protocol, and no dashboard-specific server endpoint is added.
- Do not add UI entries, dependencies, asset bindings, or build steps to
  `@badag/runtime`.
- The host Vite plugin `badag()` from `@badag/vite` serves the prebuilt assets
  at the host root in dev, emits them into the client environment's asset output
  during build, and leaves `/api/*` and Vite internals untouched. The host owns
  static asset routing: `runWorkerFirst` for `/api/*` and
  `notFoundHandling: "single-page-application"` for client routes.
- The dashboard route guards use `/api/auth/status`; until the first account
  exists every route leads to `/auth/setup`, signed-out visitors go to
  `/auth/login`, and signed-in visitors stay out of auth pages.

## Consequences

- The runtime Worker bundle and dependency graph are unchanged for API-only
  hosts.
- The dashboard build must exist before the plugin package builds; workspace
  dependency ordering handles this. Dashboard changes ship under `@badag/vite`
  in one tarball.
- The browser is a pure static bundle with no server runtime, and its
  third-party libraries stay out of the Worker bundle.
- `/api` is reserved by the runtime; the dashboard owns the remaining paths of
  the host root when the host supplies no client entry of its own.
- Live run detail uses `/api/runs/{id}/events`; list views poll only while an
  active run exists.

## Considered options

- **Embed UI source or assets in `@badag/runtime`.** Rejected: clutters a
  backend package, couples releases, and makes API-only hosts pay for UI
  dependencies and build complexity.
- **SSR framework inside the Worker.** Rejected: there is no server-rendered
  data, and it adds Worker bundle size, CPU, and runtime surface for no benefit.
- **Publish the dashboard as an independent package.** Rejected in
  [ADR 0022](0022-private-dashboard-bundled-assets.md): hosts install one
  package and assets ship with the plugin that serves them.
- **Deploy the dashboard as a separate app.** Rejected for the default
  experience: it adds CORS/preflight, cross-origin WebSockets, a second deploy,
  and contract version skew. Revisit if one dashboard must manage multiple
  runtimes or use independent auth.
- **Iframe or remote-hosted dashboard.** Rejected: cross-origin, auth, and
  layout coupling for no benefit.

## Revisit triggers

- A graph canvas is added to DAG detail, which would pull in a graph library.
- One dashboard must manage multiple runtimes, or auth is separated from the
  host Worker.
- The dashboard bundle size becomes a measured problem; route-level code
  splitting is the next step.
- A host needs the dashboard below a non-root path or alongside its own client
  app.

