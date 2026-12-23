import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import type { Plugin } from "vite";
import { defineConfig } from "vite-plus";
import { playwright } from "vite-plus/test/browser-playwright";

const escapeRegex = (value: string): string =>
    value.replaceAll(/[.*+?^${}()|[\]\\]/gu, String.raw`\$&`);

const sourceText = (source: string | Uint8Array): string => {
    if (ArrayBuffer.isView(source)) {
        return Buffer.from(source).toString("utf8");
    }

    return source;
};

const stripCssFromImportMap = (mapText: string, fileName: string): string => {
    try {
        // SAFETY: Vite's import map is a JSON object generated from
        // chunkImportMap, with string import targets.
        const parsed = JSON.parse(mapText) as {
            imports?: Record<string, string>;
        };

        if (parsed.imports === undefined) {
            return mapText;
        }

        const imports = Object.fromEntries(
            Object.entries(parsed.imports).filter(
                ([, value]) => value !== fileName && value !== `/${fileName}`
            )
        );

        return JSON.stringify({ ...parsed, imports });
    } catch {
        return mapText;
    }
};

const stripCssFromHtml = (html: string, fileName: string): string => {
    const marker = '<script type="importmap">';
    const start = html.indexOf(marker);

    if (start === -1) {
        return html;
    }

    const contentStart = start + marker.length;
    const end = html.indexOf("</script>", contentStart);

    if (end === -1) {
        return html;
    }

    const importMap = html.slice(contentStart, end);

    return `${html.slice(0, contentStart)}${stripCssFromImportMap(importMap, fileName)}${html.slice(end)}`;
};

const inlineCss = (): Plugin => ({
    enforce: "post",
    generateBundle(_options, bundle) {
        const html = bundle["index.html"];

        if (html?.type !== "asset") {
            return;
        }

        let source = sourceText(html.source);

        for (const [fileName, asset] of Object.entries(bundle)) {
            if (!fileName.endsWith(".css")) {
                continue;
            }

            if (asset.type !== "asset") {
                continue;
            }

            const linkPattern = new RegExp(
                `<link[^>]*href="/?${escapeRegex(fileName)}"[^>]*>`,
                "u"
            );

            if (!linkPattern.test(source)) {
                continue;
            }

            source = source.replace(
                linkPattern,
                `<style>${sourceText(asset.source)}</style>`
            );
            source = stripCssFromHtml(source, fileName);

            Reflect.deleteProperty(bundle, fileName);
            Reflect.deleteProperty(bundle, `${fileName}.map`);

            const importMapAsset = bundle["importmap.json"];

            if (importMapAsset?.type === "asset") {
                importMapAsset.source = stripCssFromImportMap(
                    sourceText(importMapAsset.source),
                    fileName
                );
            }
        }

        html.source = source;
    },
    name: "badag-inline-css",
});

const hostOrigin = process.env.BADAG_API_ORIGIN ?? "http://localhost:5173";

// Tests that need real browser layout, focus, and keyboard behavior.
const browserTestFiles = ["src/components/theme-toggle.test.tsx"];

// Stateless files that can share worker environments. The UI files with
// leaked async timers stay in the default isolated project.
const sharedTestFiles = [
    "src/components/cancel-run-dialog.test.tsx",
    "src/components/nodes-table.test.tsx",
    "src/components/run-events-panel.test.tsx",
    "src/components/run-header.test.tsx",
    "src/components/run-nodes-panel.test.tsx",
    "src/components/runs-table.test.tsx",
    "src/components/split-run-button.test.tsx",
    "src/components/status-badge.test.tsx",
    "src/components/ui.test.tsx",
    "src/hooks/use-live-run.test.tsx",
    "src/hooks/use-run-stream.test.tsx",
    "src/hooks/use-theme.test.tsx",
    "src/lib/auth.test.ts",
    "src/lib/format.test.ts",
    "src/lib/query-client.test.ts",
    "src/lib/run-state.test.ts",
    "src/lib/stream-wire.test.ts",
    "src/lib/theme.test.tsx",
];

export default defineConfig({
    plugins: [react(), tailwindcss(), inlineCss()],

    build: {
        chunkImportMap: true,
        emptyOutDir: true,
        outDir: "dist/app",
        rolldownOptions: {
            output: {
                // Keep the React runtime in a stable chunk so app edits do not
                // re-download it on repeat visits.
                codeSplitting: {
                    groups: [
                        {
                            name: "react",
                            priority: 20,
                            test: /node_modules[\\/](?<packages>react|react-dom|scheduler)[\\/]/u,
                        },
                    ],
                },
            },
        },
        target: "esnext",
    },

    server: {
        port: 5174,
        proxy: {
            "/api": {
                target: hostOrigin,
                ws: true,
            },
        },
    },

    test: {
        css: false,
        environment: "jsdom",
        maxWorkers: 3,
        setupFiles: ["./src/test/setup.ts"],
        projects: [
            {
                test: {
                    name: "shared",
                    include: sharedTestFiles,
                    isolate: false,
                },
            },
            {
                test: {
                    name: "isolated",
                    include: ["src/**/*.test.{ts,tsx}"],
                    exclude: [...sharedTestFiles, ...browserTestFiles],
                },
            },
            {
                test: {
                    name: "browser",
                    include: browserTestFiles,
                    setupFiles: [],
                    browser: {
                        enabled: true,
                        headless: true,
                        instances: [{ browser: "chromium" }],
                        provider: playwright(),
                    },
                },
            },
        ],
    },
});
