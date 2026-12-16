<!-- Logo lives at ./logo.png beside this README. -->
<p align="center">
  <img src="./logo.png" alt="Badag logo" width="180" />
</p>

<h1 align="center">Badag</h1>

<p align="center">
  <strong>Strongly-typed DAG definitions.</strong><br />
  Author with a dialect. Compile later.
</p>

<p align="center">
  <img alt="Tests" src="https://img.shields.io/github/actions/workflow/status/RayhanHamada/badag/ci.yml?label=tests" />
  <img alt="TypeScript strict" src="https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white" />
  <img alt="ESM only" src="https://img.shields.io/badge/module-ESM-F9A03C" />
  <img alt="MIT license" src="https://img.shields.io/badge/MIT-license-blue" />
</p>

Badag is a TypeScript SDK for authoring task graphs. It ships one dialect. The SDK builds a logical DAG — a key, optional metadata, and bitshift wiring — and stops there.

> **The graph is data. Code is keyed by node.**

## Install

```sh
pnpm add @badag/sdk
```

ESM-only and ships declaration files. The public surface is authoring-only: `dag`, the dialect's presets, and trigger-rule constants.

## Quick start

A daily pricing job: wait for the vendor drop, extract prices, route by region, and publish after the selected region finishes.

```mermaid
graph LR
    S["source-ready<br/>sensor"] --> X["extract<br/>task"]
    X --> R["route<br/>branch"]
    R --> U["us<br/>task"]
    R --> E["eu<br/>task"]
    U --> P["publish<br/>task"]
    E --> P
```

```ts
import { branch, dag, sensor, task } from "@badag/sdk";

const sourceReady = sensor("source-ready", {
    predicate: () => true,
    pollIntervalMs: 60_000,
});
const extract = task("extract", {
    run: async () => [
        { region: "us", price: 120 },
        { region: "eu", price: 110 },
    ],
});
const route = branch("route", {
    branches: ["us", "eu"] as const,
    choose: () => (process.env.REGION === "eu" ? "eu" : "us"),
});
const us = task("us", { run: () => "priced US" });
const eu = task("eu", { run: () => "priced EU" });
const publish = task("publish", {
    triggerRule: "none_failed_min_one_success",
    run: () => "published",
});

const pricing = dag("daily-pricing", {
    description: "Price the daily vendor drop per region.",
}).parse`${sourceReady} >> ${extract} >> ${route}`
    .parse`${route} >> ${[us, eu]}`.parse`${[us, eu]} >> ${publish}`;
```

`pricing` is a `DialectDAG`: a builder that carries its metadata, registers the nodes each expression names, and checks every wiring step.

```ts
pricing.key; // "daily-pricing"
pricing.description; // "Price the daily vendor drop per region."
pricing.spec().edges.length; // 6
pricing.build(); // { spec, implementations, hash }
```

## Wiring

`parse` is a tagged template. Call it once per expression; it returns the same builder, so calls chain:

```ts
dag("etl").parse`${extract} >> ${load}`;

dag("etl", { description: "Nightly load" }).parse`${source} >> ${extract}`
    .parse`${extract} >> ${load}`;
```

Bitshift notation:

- `a >> b` makes `b` downstream of `a`.
- `a << b` makes `b` upstream of `a`.
- `[a, b]` is a group; every endpoint on one side is wired to every endpoint on the other.

An edge out of a router carries the target node's key as its route label. Parsing is transactional: a rejected expression leaves the DAG unchanged, and a reused node keeps its registered definition.

## Presets

Every preset accepts `description`, `config`, and `triggerRule`; `task` also accepts `output`. No preset declares an input schema: callbacks receive only their node key.

| Preset | Role | Config | Notes |
| --- | --- | --- | --- |
| `task` | compute | — | the work |
| `branch` | router | `branches` | selects route labels |
| `sensor` | waiter | `pollIntervalMs` | predicate and interval |
| `delay` | waiter | `durationMs` | fixed wait |
| `shortCircuit` | router | `branches: ["run","skip"]` | two fixed labels |
| `trigger` | compute | `dagId`, `waitForCompletion` | targets another DAG |

`role` is config, not a node type. `triggerRule` and `retries` are stored for a future runtime; the SDK does not interpret them.

## Scope

The SDK has one authoring layer: the `dag(key, meta)` builder, with presets and `>>` / `<<` notation. `build()` returns the spec and implementations, and `check()` reports graph and dialect findings. It does not execute DAGs or persist state; execution, Durable Object orchestration, and persistence live in `@badag/engine`.

## Packages

| Package | Role |
| --- | --- |
| `@badag/sdk` | published authoring API and the dialect: builder, presets, notation, checks, DAG registry |
| `@badag/core` | internal graph model, spec, builder, and checks |
| `@badag/engine` | headless runtime: Durable Object orchestrator, D1 catalog, oRPC contract, REST/OpenAPI, and Scalar docs |
| `@badag/dashboard` | optional static React SPA: DAG catalog, graph view, runs, and live run detail |
| `@badag/vite-plugin` | host Vite plugin that serves and emits the prebuilt dashboard assets from a Worker |

## Status

Pre-release (`0.0.0`). `@badag/sdk`, `@badag/engine`, `@badag/dashboard`, and `@badag/vite-plugin` are publishable; `@badag/core` is private and bundled. Badag ships one dialect, inside the SDK. The SDK authors, builds, and registers DAGs; execution lives in the headless engine behind an oRPC contract, and the optional dashboard is a static SPA that consumes that contract.

## Releasing

Publishing uses [Changesets](https://changesets.dev). `@badag/sdk`, `@badag/engine`, `@badag/dashboard`, and `@badag/vite-plugin` are versioned and published; `@badag/core` and `examples/*` are private and never versioned.

1. Run `pnpm exec changeset` in the branch that changes a package and commit the generated `.changeset/*.md` file.
2. On `main`, `.github/workflows/release.yml` opens or updates a **Version Packages** PR with the bumps and `CHANGELOG.md` entries.
3. Merge that PR to release: the workflow publishes any version missing from the registry, pushes the package tags, and creates GitHub releases.

Publishing requires either:

- **Trusted publishing (recommended).** On npmjs.com, add a GitHub Actions trusted publisher to each package for repository `get-badag/badag` and workflow `release.yml`, with **`npm publish` allowed** (not just stage). No secret is needed; npm attaches provenance automatically.
- **`NPM_TOKEN`.** Add a granular npm access token with **Bypass 2FA** enabled as a repository secret. GitHub Actions cannot answer a one-time password, and npm removes direct publishing with bypass-2FA tokens in January 2027.

Without authentication the workflow still opens Version Packages PRs; merging one neither publishes nor fails, and the release resumes once authentication is available.
