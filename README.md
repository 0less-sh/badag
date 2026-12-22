<!-- Logo lives at ./logo.png beside this README. -->
<p align="center">
  <img src="./logo.png" alt="Badag logo" width="180" />
</p>

<h1 align="center">Badag</h1>

<p align="center">
  <strong>Strongly-typed DAG definitions for Cloudflare Workers.</strong><br />
  Define with a dialect. Run headlessly. Inspect in a dashboard.
</p>

<p align="center">
  <img alt="Tests" src="https://img.shields.io/github/actions/workflow/status/get-badag/badag/ci.yml?label=tests" />
  <img alt="TypeScript strict" src="https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white" />
  <img alt="ESM only" src="https://img.shields.io/badge/module-ESM-F9A03C" />
  <img alt="Apache-2.0 license" src="https://img.shields.io/badge/Apache--2.0-license-blue" />
</p>

Badag is a TypeScript toolkit for defining DAGs, running them on Cloudflare Workers, and watching them work. Define DAGs with one dialect, keep the graph as plain data, and keep your code keyed by node.

> **The graph is data. Code is keyed by node.**

## Getting started

Scaffold a complete starter Worker:

```sh
vp create badag my-dag-worker
```

Then follow the **[create-badag guide](packages/create-badag/README.md)** for installation options with other package managers, database migration, and the dev server.

Read the **[documentation site](apps/docs/README.md)** for guides on writing DAGs with `@badag/sdk` and running or scheduling them. It is published at [get-badag.github.io/badag](https://get-badag.github.io/badag/).

Want just the SDK? Add it and read the **[SDK guide](packages/sdk/README.md)**:

```sh
vp add @badag/sdk
```

```ts
import { dag, task } from "@badag/sdk";

const extract = task("extract", { run: () => 42 });
const load = task("load", { run: () => "stored" });

export const etl = dag("etl").parse`${extract} >> ${load}`;
```

## Packages

| Package | What it does |
| --- | --- |
| [`create-badag`](packages/create-badag/README.md) | Scaffold a Badag starter Worker. |
| [`@badag/sdk`](packages/sdk/README.md) | Define DAGs: builder, presets, wiring notation, checks, and registry. |
| [`@badag/runtime`](packages/runtime/README.md) | Run DAGs on Workers with Durable Objects, D1, auth, RPC, and OpenAPI docs. |
| [`@badag/vite`](packages/vite/README.md) | Serve and build the dashboard in a Worker host. |
| [`@badag/dashboard`](packages/dashboard/README.md) | Private React dashboard for DAGs, schedules, runs, and auth; bundled into `@badag/vite`. |
| [`@badag/core`](packages/core/README.md) | Internal graph core, bundled into the SDK and runtime. |

## Contributing

Issues and pull requests are welcome at [get-badag/badag](https://github.com/get-badag/badag). Run `vp install`, `vp check`, and `vp test run` before submitting changes.

## License

Apache-2.0. See [LICENSE](LICENSE).
