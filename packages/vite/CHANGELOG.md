# @badag/vite

## 0.2.2

### Patch Changes

- [#72](https://github.com/0less-sh/badag/pull/72) [`8ee4fc7`](https://github.com/0less-sh/badag/commit/8ee4fc7427a6b9398781f0247751e2f9eb35017e) Thanks [@RayhanHamada](https://github.com/RayhanHamada)! - Load dashboard views with lazy routes and defer the schedule dialog chunk, and reuse a stable React vendor chunk for repeat visits.

## 0.2.1

### Patch Changes

- [#69](https://github.com/0less-sh/badag/pull/69) [`8dd74d7`](https://github.com/0less-sh/badag/commit/8dd74d7c0969d741450b5669084683fab5ca0868) Thanks [@RayhanHamada](https://github.com/RayhanHamada)! - Migrate repository metadata, links, and changeset references from `get-badag` to the `0less-sh` organization.

## 0.2.0

### Minor Changes

- [#57](https://github.com/get-badag/badag/pull/57) [`51c62f2`](https://github.com/get-badag/badag/commit/51c62f2e3324fc1457f0f226e82e3698f0acf87e) Thanks [@RayhanHamada](https://github.com/RayhanHamada)! - add notice for local db migration on vite

- [#55](https://github.com/get-badag/badag/pull/55) [`2beea49`](https://github.com/get-badag/badag/commit/2beea49d875dd0de876a477ea444a9018670ab8a) Thanks [@RayhanHamada](https://github.com/RayhanHamada)! - Apply `@badag/runtime`'s main D1 migrations automatically when `badag()` starts a Vite dev server, removing the need for template migration copies and manual `db:migrate` scripts. `@badag/vite` now accepts `localDatabaseId` for overriding the local D1 database id.

### Patch Changes

- [#60](https://github.com/get-badag/badag/pull/60) [`f2d69f2`](https://github.com/get-badag/badag/commit/f2d69f24b33105a0632e1ca7f523cc54c5c64629) Thanks [@RayhanHamada](https://github.com/RayhanHamada)! - Update `vite-plus` to `1.11.1`.

## 0.1.1

### Patch Changes

- [#53](https://github.com/get-badag/badag/pull/53) [`0db4f2c`](https://github.com/get-badag/badag/commit/0db4f2c036846e71523918c5c21e146c09117089) Thanks [@RayhanHamada](https://github.com/RayhanHamada)! - Simplify package READMEs with installation, usage, API, contributing, and license sections, add a compact root README that guides new users to `create-badag`, and replace "authoring" terminology with definition terminology.

## 0.1.0

### Minor Changes

- [#49](https://github.com/get-badag/badag/pull/49) [`7b4a960`](https://github.com/get-badag/badag/commit/7b4a9606a6d14f34795636f1821fb53bef7e7620) Thanks [@RayhanHamada](https://github.com/RayhanHamada)! - Extract the dashboard host Vite plugin into `@badag/vite`. Import `badag` from `@badag/vite` instead of `@badag/dashboard/vite`.
