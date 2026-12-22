# @badag/runtime

## 0.2.1

### Patch Changes

- [#69](https://github.com/0less-sh/badag/pull/69) [`8dd74d7`](https://github.com/0less-sh/badag/commit/8dd74d7c0969d741450b5669084683fab5ca0868) Thanks [@RayhanHamada](https://github.com/RayhanHamada)! - Migrate repository metadata, links, and changeset references from `get-badag` to the `0less-sh` organization.
- Updated dependencies [[`8dd74d7`](https://github.com/0less-sh/badag/commit/8dd74d7c0969d741450b5669084683fab5ca0868)]:
  - @badag/sdk@0.3.1

## 0.2.0

### Minor Changes

- [#65](https://github.com/get-badag/badag/pull/65) [`1c83310`](https://github.com/get-badag/badag/commit/1c83310245c82891b7d1f8bc0defbcd0dd318070) Thanks [@RayhanHamada](https://github.com/RayhanHamada)! - Remove unused content hashing and the unused trigger `run` option from the SDK, drop the unused `queued` node status from the runtime contract, align package metadata (license, descriptions), and update the READMEs, glossary, and ADRs with the runtime, schedule, and authentication model.

### Patch Changes

- Updated dependencies [[`1c83310`](https://github.com/get-badag/badag/commit/1c83310245c82891b7d1f8bc0defbcd0dd318070)]:
  - @badag/sdk@0.3.0

## 0.1.0

### Minor Changes

- [#59](https://github.com/get-badag/badag/pull/59) [`b7e3712`](https://github.com/get-badag/badag/commit/b7e3712110a6d473c3deb6e5c9e173102b0a68b3) Thanks [@RayhanHamada](https://github.com/RayhanHamada)! - Remove schedule metadata from DAG definitions. Add user-created cron schedules through the API and dashboard. The runtime validates cron expressions and timezones, stores schedules in D1, and starts one run per occurrence through the `Scheduler` Durable Object.

### Patch Changes

- [#60](https://github.com/get-badag/badag/pull/60) [`f2d69f2`](https://github.com/get-badag/badag/commit/f2d69f24b33105a0632e1ca7f523cc54c5c64629) Thanks [@RayhanHamada](https://github.com/RayhanHamada)! - Update `vite-plus` to `1.11.1`.

- [#55](https://github.com/get-badag/badag/pull/55) [`a353b68`](https://github.com/get-badag/badag/commit/a353b68badd7bdc7260a6030d34a46ad587737c0) Thanks [@RayhanHamada](https://github.com/RayhanHamada)! - Update `@cffn/cffn` to `^0.4.1`.
- Updated dependencies [[`b7e3712`](https://github.com/get-badag/badag/commit/b7e3712110a6d473c3deb6e5c9e173102b0a68b3)]:
  - @badag/sdk@0.2.0

## 0.0.2

### Patch Changes

- [#53](https://github.com/get-badag/badag/pull/53) [`0db4f2c`](https://github.com/get-badag/badag/commit/0db4f2c036846e71523918c5c21e146c09117089) Thanks [@RayhanHamada](https://github.com/RayhanHamada)! - Simplify package READMEs with installation, usage, API, contributing, and license sections, add a compact root README that guides new users to `create-badag`, and replace "authoring" terminology with definition terminology.
- Updated dependencies [[`0db4f2c`](https://github.com/get-badag/badag/commit/0db4f2c036846e71523918c5c21e146c09117089)]:
  - @badag/sdk@0.1.1

## 0.0.1

### Patch Changes

- Updated dependencies [[`102bc52`](https://github.com/get-badag/badag/commit/102bc52b203386ce6370b0a4514001ce4f9fe668)]:
  - @badag/sdk@0.1.0
