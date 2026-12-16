# @badag/vite-plugin

Host Vite plugin for the optional Badag dashboard. It bundles the prebuilt dashboard SPA, serves it at the host root in dev, and emits its files into the host's client asset output on build.

## Install

```sh
pnpm add @badag/vite-plugin
```

## Usage

Put the plugin before the Cloudflare Vite plugin:

```ts
// vite.config.ts
import { badag } from "@badag/vite-plugin";
import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite-plus";

export default defineConfig({
    plugins: [badag(), cloudflare()],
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

## Behavior

- Dev: serves the built dashboard at the host root and falls back to `index.html` for client routes. `/api/*`, Vite internals, and Cloudflare internals pass through.
- Build: emits the dashboard files into the client environment's asset output so the host's static assets routing serves them.
- The plugin only takes ownership of the client build when the host has no `index.html` or configured client input.
- Build `@badag/dashboard` before the host `dev` or `build`; the workspace dependency order from `pnpm run build` does this automatically.

## Options

```ts
interface BadagDashboardOptions {
    /** Directory containing the built dashboard. Defaults to the dashboard assets bundled with this package. */
    readonly directory?: string;
}
```

Use `directory` to serve a dashboard build from a non-default location.
