# Dashboard is private and bundled into `@badag/vite-plugin`

**Status**: Accepted. Supersedes the distribution decisions in [ADR 0021](0021-dashboard-vite-plugin-package.md).

## Context

ADR 0021 made `@badag/dashboard` a published package and gave
`@badag/vite-plugin` a runtime dependency on it. Hosts install only
`@badag/vite-plugin`, and the dashboard is a workspace-only static SPA build.
Publishing the dashboard adds a second public package and release coupling for
assets that only the plugin serves.

## Decision

- Keep `@badag/dashboard` as a private workspace package; it is not versioned
  or published.
- Declare `@badag/dashboard` as a workspace devDependency of
  `@badag/vite-plugin` so recursive builds build the dashboard first.
- Building `@badag/vite-plugin` copies the dashboard's `dist/app` into its own
  `dist/app`; the plugin resolves its default assets from there. The
  `directory` option still overrides the location.
- `@badag/vite-plugin` has no runtime dependency on `@badag/dashboard`.

## Consequences

- Hosts install one public package, `@badag/vite-plugin`, and receive the
  dashboard assets inside its tarball.
- Dashboard changes ship under `@badag/vite-plugin`'s version.
- The dashboard is not independently installable from npm.
