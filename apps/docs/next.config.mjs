import { createMDX } from "fumadocs-mdx/next";

const withMDX = createMDX();

/** @type {import('next').NextConfig} */
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "/badag";

const config = {
    output: "export",
    basePath,
    trailingSlash: true,
    images: {
        unoptimized: true,
    },
    reactStrictMode: true,
    serverExternalPackages: ["typescript"],
};

export default withMDX(config);
