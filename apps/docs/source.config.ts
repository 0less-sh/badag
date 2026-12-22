import { rehypeCodeDefaultOptions } from "fumadocs-core/mdx-plugins";
import { defineConfig } from "fumadocs-mdx/config";
import { transformerTwoslash } from "fumadocs-twoslash";
import { createFileSystemTypesCache } from "fumadocs-twoslash/cache-fs";
import {
    remarkAutoTypeTable,
    createGenerator,
    createFileSystemGeneratorCache,
} from "fumadocs-typescript";

const generator = createGenerator({
    cache: createFileSystemGeneratorCache(".cache/fumadocs-typescript"),
});

export default defineConfig({
    mdxOptions: {
        remarkPlugins: [[remarkAutoTypeTable, { generator }]],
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
    },
});
