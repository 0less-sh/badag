# create-badag

Create a [Badag](https://github.com/get-badag/badag) starter Worker.

```sh
bun create badag
bun create badag my-dag-worker
```

The generated project carries the same layout as `examples/playground`: DAG definitions in `src/dags/`, a Worker entrypoint in `src/index.ts`, `cloudflare.config.ts`, `vite.config.ts`, local D1 migrations, and configs. It depends on `@badag/runtime`, `@badag/sdk`, and `@badag/vite` at `latest`.

Options:

- `--force`: overwrite files in a non-empty destination.
- `--no-install`: scaffold without running the package manager.

After scaffolding, run `db:migrate` and `dev` in the new project.
