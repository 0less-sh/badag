---
"@badag/vite": minor
"create-badag": patch
---

Apply `@badag/runtime`'s main D1 migrations automatically when `badag()` starts a Vite dev server, removing the need for template migration copies and manual `db:migrate` scripts. `@badag/vite` now accepts `localDatabaseId` for overriding the local D1 database id.
