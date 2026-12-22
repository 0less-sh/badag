# create-badag

## 0.1.5

### Patch Changes

- [#69](https://github.com/0less-sh/badag/pull/69) [`8dd74d7`](https://github.com/0less-sh/badag/commit/8dd74d7c0969d741450b5669084683fab5ca0868) Thanks [@RayhanHamada](https://github.com/RayhanHamada)! - Migrate repository metadata, links, and changeset references from `get-badag` to the `0less-sh` organization.

## 0.1.4

### Patch Changes

- [#65](https://github.com/get-badag/badag/pull/65) [`1c83310`](https://github.com/get-badag/badag/commit/1c83310245c82891b7d1f8bc0defbcd0dd318070) Thanks [@RayhanHamada](https://github.com/RayhanHamada)! - Remove unused content hashing and the unused trigger `run` option from the SDK, drop the unused `queued` node status from the runtime contract, align package metadata (license, descriptions), and update the READMEs, glossary, and ADRs with the runtime, schedule, and authentication model.

## 0.1.3

### Patch Changes

- [#62](https://github.com/get-badag/badag/pull/62) [`4667576`](https://github.com/get-badag/badag/commit/46675768f2abec6ecd202f90152d4a2acfba6cad) Thanks [@RayhanHamada](https://github.com/RayhanHamada)! - Update starter template dependencies to current releases, including `vite-plus` `1.11.1`, `@voidzero-dev/vite-plus-core` `8.4.4001`, `@cloudflare/vite-plugin` `^2.2.0`, `@cloudflare/workers-types` `^5.20261217.1`, and `arktype` `^3.0.11`.

## 0.1.2

### Patch Changes

- [#60](https://github.com/get-badag/badag/pull/60) [`f2d69f2`](https://github.com/get-badag/badag/commit/f2d69f24b33105a0632e1ca7f523cc54c5c64629) Thanks [@RayhanHamada](https://github.com/RayhanHamada)! - Update `vite-plus` to `1.11.1`.

- [#55](https://github.com/get-badag/badag/pull/55) [`2beea49`](https://github.com/get-badag/badag/commit/2beea49d875dd0de876a477ea444a9018670ab8a) Thanks [@RayhanHamada](https://github.com/RayhanHamada)! - Apply `@badag/runtime`'s main D1 migrations automatically when `badag()` starts a Vite dev server, removing the need for template migration copies and manual `db:migrate` scripts. `@badag/vite` now accepts `localDatabaseId` for overriding the local D1 database id.

## 0.1.1

### Patch Changes

- [#53](https://github.com/get-badag/badag/pull/53) [`0db4f2c`](https://github.com/get-badag/badag/commit/0db4f2c036846e71523918c5c21e146c09117089) Thanks [@RayhanHamada](https://github.com/RayhanHamada)! - Simplify package READMEs with installation, usage, API, contributing, and license sections, add a compact root README that guides new users to `create-badag`, and replace "authoring" terminology with definition terminology.

## 0.1.0

### Minor Changes

- [#50](https://github.com/get-badag/badag/pull/50) [`8aaddbd`](https://github.com/get-badag/badag/commit/8aaddbdbe627a6ce5d5a7dcdad6bab2c1e7bce91) Thanks [@RayhanHamada](https://github.com/RayhanHamada)! - Add `create-badag`, the starter generator behind `bun create badag`. It scaffolds the Playground-style Worker layout with `@badag/runtime`, `@badag/sdk`, and `@badag/vite` pinned to `latest`.
