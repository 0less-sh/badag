# Dashboard host Vite plugin ships as `@badag/vite`

**Status**: Accepted. Distribution updated by [ADR 0022](0022-private-dashboard-bundled-assets.md); the plugin ownership decision remains.

## Context

The host Vite plugin originally lived on `@badag/dashboard/vite`. That couples a
host build tool with the SPA package and forces the dashboard package to build
and publish host-side Node code alongside browser assets.

## Decision

- Move the host Vite plugin to its own public package, `@badag/vite`.
- Export `badag` from `@badag/vite`.
- `@badag/dashboard` owns only the SPA and its `dist/app` build; it no longer
  exports the plugin.
- `@badag/vite` builds the dashboard first through a workspace devDependency and
  copies the assets into its own package (see [ADR 0022](0022-private-dashboard-bundled-assets.md)). The
  `directory` option still overrides the location.

## Consequences

- Hosts import the plugin from `@badag/vite` only.
- Building the host requires the dashboard SPA build and the plugin build;
  recursive workspace builds handle the order.
- Plugin and dashboard releases are coordinated through the workspace bundle.

