# create-badag

Scaffold a Badag starter Worker with DAG definitions in `src/dags/`, a Worker entrypoint, `cloudflare.config.ts`, and `vite.config.ts`. The generated project depends on `@badag/runtime`, `@badag/sdk`, and `@badag/vite` at `latest`.

## Installation

| Package manager | Command |
| --- | --- |
| vp | `vp create badag my-dag-worker` |
| npm | `npm create badag@latest my-dag-worker` |
| pnpm | `pnpm create badag my-dag-worker` |
| yarn | `yarn create badag my-dag-worker` |
| bun | `bun create badag my-dag-worker` |

## Usage

After scaffolding, start the dev server from the new project:

```sh
vp run dev
```

`badag()` migrates the local D1 database from `@badag/runtime` before the dev server starts. If you scaffolded with `--no-install`, run your package manager's install command first (for example `npm install` or `vp install`). The dashboard runs at `http://localhost:5173`, the API is under `/api`, and the Scalar reference is at `/api/docs`.

## API

```text
create-badag [directory] [options]
```

- `--force` — overwrite files in a non-empty destination.
- `--no-install` — scaffold without installing dependencies.
- `-h`, `--help` — show help.
- `-v`, `--version` — show the version.

Generated layout: `src/index.ts` exports the runtime and Durable Objects; `src/dags/` holds DAG builders; `cloudflare.config.ts` and `vite.config.ts` wire the Worker and dashboard.

## Contributing

Open an issue or pull request at [get-badag/badag](https://github.com/get-badag/badag). Run `vp install`, `vp check`, and `vp test run` before submitting changes.

## License

Apache-2.0. See [LICENSE](../../LICENSE).
