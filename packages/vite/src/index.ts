import {
    createReadStream,
    existsSync,
    readFileSync,
    readdirSync,
    statSync,
} from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

import type { Plugin } from "vite";

const UI_PREFIX = "/_badag";
const ASSET_PREFIX = "_badag";
const VIRTUAL_ENTRY = "virtual:badag-client-entry";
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

interface BadagViteOptions {
    /** Disable UI asset injection if the host serves its own dashboard. */
    readonly ui?: boolean;
}

/**
 * Serve and emit the prebuilt Badag dashboard.
 *
 * Dev: `/_badag/*` is served from the engine's `ui-dist` directory. The engine
 * handler reads it through the `ASSETS` binding, which points at Vite's
 * middleware stack in dev.
 *
 * Build: every UI file is emitted into the client environment's bundle, which
 * the Cloudflare Vite plugin writes to the Build Output assets directory.
 */
export function badag(options: BadagViteOptions = {}): Plugin {
    if (options.ui === false) {
        return { name: "badag:noop" };
    }

    let uiDirectory: string | undefined;

    return {
        name: "badag:ui",

        config(config) {
            const root = config.root ?? process.cwd();
            const { build } = config;

            const hasInput =
                build?.rolldownOptions?.input !== undefined ||
                build?.rollupOptions?.input !== undefined;

            const hasHtml = existsSync(path.join(root, "index.html"));

            if (!(hasInput || hasHtml)) {
                config.build = {
                    ...build,
                    rolldownOptions: {
                        ...build?.rolldownOptions,
                        input: { badag: VIRTUAL_ENTRY },
                    },
                };
            }
        },

        configResolved(config) {
            const require = createRequire(
                path.join(config.root, "package.json")
            );

            const enginePackage = require.resolve("@badag/engine/package.json");

            uiDirectory = path.join(path.dirname(enginePackage), "ui-dist");

            if (!existsSync(uiDirectory)) {
                throw new Error(
                    `Badag UI assets are missing at ${uiDirectory}; run the engine's UI build before starting the host dev server or build.`
                );
            }
        },

        load(id) {
            if (id === RESOLVED_VIRTUAL_ENTRY) {
                return "export {};";
            }
        },

        resolveId(id) {
            if (id === VIRTUAL_ENTRY) {
                return RESOLVED_VIRTUAL_ENTRY;
            }
        },

        configureServer(server) {
            server.middlewares.use((request, response, next) => {
                const rawUrl = request.url ?? "/";
                const { pathname } = new URL(rawUrl, "http://badag.local");

                if (
                    !pathname.startsWith(`${UI_PREFIX}/`) ||
                    uiDirectory === undefined
                ) {
                    next();

                    return;
                }

                let relative: string;

                try {
                    relative = decodeURIComponent(
                        pathname.slice(UI_PREFIX.length + 1)
                    );
                } catch {
                    next();

                    return;
                }

                if (relative.length === 0 || relative.endsWith("/")) {
                    relative += "index.html";
                }

                const file = path.resolve(uiDirectory, relative);
                const root = path.resolve(uiDirectory);

                if (file !== root && !file.startsWith(`${root}${path.sep}`)) {
                    next();

                    return;
                }

                if (!existsSync(file) || !statSync(file).isFile()) {
                    next();

                    return;
                }

                response.statusCode = 200;
                response.setHeader("Content-Type", contentType(file));

                if (request.method === "HEAD") {
                    response.end();

                    return;
                }

                createReadStream(file).pipe(response);
            });
        },

        generateBundle() {
            if (
                this.environment.name !== "client" ||
                uiDirectory === undefined
            ) {
                return;
            }

            for (const relative of walk(uiDirectory)) {
                this.emitFile({
                    fileName: `${ASSET_PREFIX}/${relative}`,
                    source: readFileSync(path.join(uiDirectory, relative)),
                    type: "asset",
                });
            }
        },
    };
}

export type { BadagViteOptions };
