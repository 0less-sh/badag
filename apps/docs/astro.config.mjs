import fumadocs from "@fumadocs/astro";
import { remarkAutoTypeTable } from "@fumadocs/satteri/remark-auto-type-table";
import tailwindcss from "@tailwindcss/vite";
// @ts-check
import { defineConfig } from "astro/config";
import { rehypeCodeDefaultOptions } from "fumadocs-core/mdx-plugins";
import { transformerTwoslash } from "fumadocs-twoslash";
import { createFileSystemTypesCache } from "fumadocs-twoslash/cache-fs";
import {
    createFileSystemGeneratorCache,
    createGenerator,
} from "fumadocs-typescript";

const generator = createGenerator({
    cache: createFileSystemGeneratorCache(".cache/fumadocs-typescript"),
});

const configuredBase = process.env.PUBLIC_BASE_PATH ?? "/badag";
const base = configuredBase === "" ? "/" : configuredBase;
const site = process.env.PUBLIC_SITE_URL ?? "https://0less-sh.github.io";

export default defineConfig({
    site,
    base,

    integrations: [
        fumadocs({
            components: "./src/components/mdx.tsx",
            mdastPlugins: [remarkAutoTypeTable({ generator })],
            rehypeCodeOptions: {
                transformers: [
                    ...(rehypeCodeDefaultOptions.transformers ?? []),
                    transformerTwoslash({
                        typesCache: createFileSystemTypesCache({
                            dir: ".cache/twoslash",
                        }),
                    }),
                ],
            },
        }),
    ],

    vite: {
        plugins: [tailwindcss()],
    },
});
