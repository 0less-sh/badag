# Dashboard host Vite plugin ships as `@badag/vite-plugin`

**Status**: Accepted. Distribution updated by [ADR 0022](0022-private-dashboard-bundled-assets.md). Supersedes the plugin-export decision in [ADR 0020](0020-dashboard-package-and-host-assets.md).

## Context

ADR 0020 put the host Vite plugin on `@badag/dashboard/vite`. That couples a host build tool with the SPA package and forces the dashboard package to build and publish host-side Node code alongside browser assets.

## Decision

- Move the host Vite plugin to its own public package, `@badag/vite-plugin`.
- Export `badag` from `@badag/vite-plugin`.
- `@badag/dashboard` owns only the SPA and its `dist/app` build; it no longer exports the plugin.
- `@badag/vite-plugin` depends on `@badag/dashboard` and resolves the default assets from that package's `dist/app`. The `directory` option still overrides the location.

## Consequences

- Hosts import the plugin from `@badag/vite-plugin`; the dashboard package is installed transitively.
- Building the host requires both the dashboard SPA build and the plugin build; workspace dependency order and the playground `dev` script handle that.
- Plugin and dashboard releases remain coordinated through the workspace dependency.
