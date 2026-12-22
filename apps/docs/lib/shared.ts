import { createGetUrl } from "fumadocs-core/source";

export const appName = "Badag";
export const docsRoute = "/docs";
export const docsImageRoute = "/og/docs";

export const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "/badag";

export const siteUrl = (
    process.env.NEXT_PUBLIC_SITE_URL ?? "https://get-badag.github.io"
).replace(/\/$/u, "");

export const siteOrigin = `${siteUrl}${basePath}/`;

export function withBasePath(path: string) {
    return `${basePath}${path}`;
}

export function absoluteUrl(path: string) {
    return `${siteUrl}${withBasePath(path)}`;
}

export const gitConfig = {
    user: "get-badag",
    repo: "badag",
    branch: "main",
};

const getImageUrl = createGetUrl(docsImageRoute);

export function getPageImageUrl(page: { slugs: string[]; locale?: string }) {
    const segments = [...page.slugs, "image.png"];

    return { segments, url: absoluteUrl(getImageUrl(segments, page.locale)) };
}
