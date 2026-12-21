---
"@badag/runtime": minor
"@badag/sdk": minor
"@badag/dashboard": minor
---

Remove schedule metadata from DAG definitions. Add user-created cron schedules through the API and dashboard. The runtime validates cron expressions and timezones, stores schedules in D1, and starts one run per occurrence through the `Scheduler` Durable Object.
