# @badag/vite

Vite plugin for Badag: applies `@badag/runtime`'s main D1 migrations in development, serves the prebuilt dashboard SPA, and emits its assets into the host Worker build. It handles `/api/*` pass-through and SPA fallback, and only takes ownership of the client build when the host has no `index.html` or configured client input.

## Installation

| Package manager | Command |
| --- | --- |
| vp | `vp add @badag/vite` |
| npm | `npm install @badag/vite` |
| pnpm | `pnpm add @badag/vite` |
| yarn | `yarn add @badag/vite` |
| bun | `bun add @badag/vite` |

## Usage

Add the plugin to the host config:

```ts
// vite.config.ts
import { badag } from "@badag/vite";
import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite-plus";

export default defineConfig({
    plugins: [badag(), cloudflare()],
});
```

Declare static assets routing so `/api/*` reaches the Worker and client routes fall back to the SPA shell:

```ts
// cloudflare.config.ts
worker: {
    ...badagWorker({ name: "my-worker", entrypoint, mode }),
    assets: {
        notFoundHandling: "single-page-application",
        runWorkerFirst: ["/api/*"],
    },
},
```

In the monorepo, build `@badag/dashboard` before starting the host `dev` or `build`; the workspace build order handles this automatically.

## API

- `badag(options?)` returns the Vite plugin.
- `BadagDashboardOptions.directory` overrides the dashboard build directory; defaults to the dashboard assets bundled with this package.
- `BadagDashboardOptions.localDatabaseId` overrides the local D1 database id migrations apply to; defaults to the zero UUID `badagWorker()` binds locally.
- Dev: applies the main D1 migrations exported by the host project's `@badag/runtime`, using the `cf` CLI and `d1_migrations` bookkeeping, before the dev server starts; serves the dashboard at the host root, falls back to `index.html` for client routes, and passes through `/api/*`, Vite internals, and Cloudflare internals.
- Build: emits the dashboard files into the client environment's asset output.

## Contributing

Open an issue or pull request at [get-badag/badag](https://github.com/get-badag/badag). Run `vp install`, `vp check`, and `vp test run` before submitting changes.

## License

Apache-2.0. See [LICENSE](../../LICENSE).
