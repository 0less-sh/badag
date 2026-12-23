import {
    createReadStream,
    existsSync,
    readFileSync,
    readdirSync,
    statSync,
} from "node:fs";
import path from "node:path";

import type { Plugin, ViteDevServer } from "vite";

import { applyLocalMigrations } from "./migrations.ts";

const DASHBOARD_APP_DIR = path.join(import.meta.dirname, "app");

const VIRTUAL_ENTRY = "virtual:badag-dashboard-entry";
const RESOLVED_VIRTUAL_ENTRY = `\0${VIRTUAL_ENTRY}`;

const MIME_TYPES = new Map<string, string>([
    [".css", "text/css; charset=utf-8"],
    [".html", "text/html; charset=utf-8"],
    [".ico", "image/x-icon"],
    [".js", "text/javascript; charset=utf-8"],
    [".json", "application/json; charset=utf-8"],
    [".map", "application/json; charset=utf-8"],
    [".svg", "image/svg+xml"],
    [".txt", "text/plain; charset=utf-8"],
    [".woff", "font/woff"],
    [".woff2", "font/woff2"],
]);

const contentType = (file: string): string =>
    MIME_TYPES.get(path.extname(file).toLowerCase()) ??
    "application/octet-stream";

const walk = (directory: string, prefix = ""): string[] => {
    const entries: string[] = [];

    for (const entry of readdirSync(directory, { withFileTypes: true })) {
        const relative = path.join(prefix, entry.name);

        if (entry.isDirectory()) {
            entries.push(...walk(path.join(directory, entry.name), relative));
        } else if (entry.isFile()) {
            entries.push(relative);
        }
    }

    return entries;
};

export interface BadagDashboardOptions {
    /** Directory containing the built dashboard. Defaults to the dashboard assets bundled with this package. */
    readonly directory?: string;
    /** Local D1 database id the dev server binds. Defaults to the zero UUID badagWorker uses locally. */
    readonly localDatabaseId?: string;
}

const servesDashboardPath = (pathname: string): boolean => {
    if (
        pathname === "/api" ||
        pathname.startsWith("/api/") ||
        pathname.startsWith("/@") ||
        pathname.startsWith("/node_modules/") ||
        pathname.startsWith("/__") ||
        pathname.startsWith("/cdn-cgi/")
    ) {
        return false;
    }

    return true;
};

/**
 * Serve and emit the prebuilt Badag dashboard from a Worker host.
 *
 * Dev: applies `@badag/runtime`'s main D1 migrations to the local database
 * before the dev server starts, serves the built dashboard at the host root,
 * and falls back to `index.html` for client routes. `/api/*` passes through to
 * the Worker. Build: emits the dashboard files into the client environment's
 * asset output, so the host's static assets routing serves them.
 */
export function badag(options: BadagDashboardOptions = {}): Plugin {
    const directory =
        options.directory === undefined
            ? DASHBOARD_APP_DIR
            : path.resolve(options.directory);

    let ownsClient = false;

    return {
        name: "badag-dashboard",
        enforce: "pre",

        config(config) {
            const root = config.root
                ? path.resolve(config.root)
                : process.cwd();

            const { build } = config;

            const hasInput = build?.rolldownOptions?.input !== undefined;

            const hasHtml = existsSync(path.join(root, "index.html"));

            ownsClient = !(hasInput || hasHtml);

            if (!ownsClient) {
                return;
            }

            return {
                build: {
                    ...build,
                    rolldownOptions: {
                        ...build?.rolldownOptions,
                        input: { badag: VIRTUAL_ENTRY },
                    },
                },
            };
        },

        configResolved() {
            if (!ownsClient) {
                return;
            }

            if (!existsSync(directory)) {
                throw new Error(
                    `Badag dashboard assets are missing at ${directory}; run the dashboard build before starting the host dev server or build.`
                );
            }
        },

        // Hook filters skip the JavaScript call for every other module. The
        // guards stay for hosts that ignore filters.
        resolveId: {
            filter: { id: /^virtual:badag-dashboard-entry$/u },
            handler(id) {
                if (id === VIRTUAL_ENTRY) {
                    return RESOLVED_VIRTUAL_ENTRY;
                }
            },
        },

        load: {
            filter: { id: /^\0?virtual:badag-dashboard-entry$/u },
            handler(id) {
                if (id === RESOLVED_VIRTUAL_ENTRY) {
                    return "export {};";
                }
            },
        },

        async configureServer(server: ViteDevServer) {
            const applied = await applyLocalMigrations(
                server.config.root,
                options.localDatabaseId
            );

            if (applied.length === 0) {
                server.config.logger.info(
                    "badag: local D1 migrations are up to date"
                );
            } else {
                server.config.logger.info(
                    `badag: applied local D1 migration(s)`
                );
            }

            if (!ownsClient) {
                return;
            }

            server.middlewares.use((request, response, next) => {
                const rawUrl = request.url ?? "/";
                const { pathname } = new URL(rawUrl, "http://badag.local");

                if (!servesDashboardPath(pathname)) {
                    next();

                    return;
                }

                let relative: string;

                try {
                    relative = decodeURIComponent(
                        pathname.replace(/^\/+/u, "")
                    );
                } catch {
                    next();

                    return;
                }

                const hasExtension = path.extname(relative) !== "";
                let candidates: string[];

                if (relative === "" || pathname.endsWith("/")) {
                    candidates = [path.join(relative, "index.html")];
                } else if (hasExtension) {
                    candidates = [relative];
                } else {
                    candidates = [relative, "index.html"];
                }

                for (const candidate of candidates) {
                    const file = path.resolve(directory, candidate);
                    const relativeToRoot = path.relative(directory, file);

                    if (
                        relativeToRoot.startsWith("..") ||
                        path.isAbsolute(relativeToRoot) ||
                        !existsSync(file) ||
                        !statSync(file).isFile()
                    ) {
                        continue;
                    }

                    response.statusCode = 200;
                    response.setHeader("Content-Type", contentType(file));

                    if (request.method === "HEAD") {
                        response.end();

                        return;
                    }

                    createReadStream(file).pipe(response);

                    return;
                }

                next();
            });
        },

        generateBundle() {
            if (!ownsClient || this.environment.name !== "client") {
                return;
            }

            for (const relative of walk(directory)) {
                this.emitFile({
                    fileName: relative,
                    source: readFileSync(path.join(directory, relative)),
                    type: "asset",
                });
            }
        },
    };
}
