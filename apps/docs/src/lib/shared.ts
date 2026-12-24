import { createGetUrl } from "fumadocs-core/source";

export const appName = "Badag";
export const docsRoute = "/docs";
export const docsImageRoute = "/og/docs";

const baseUrl = import.meta.env.BASE_URL ?? "/";

export const basePath = baseUrl.replace(/\/$/u, "");

export const siteUrl = (
    import.meta.env.SITE ?? "https://0less-sh.github.io"
).replace(/\/$/u, "");

export const siteOrigin = `${siteUrl}${basePath}/`;

export function withBasePath(path: string) {
    if (!basePath || !path.startsWith("/") || path.startsWith("//")) {
        return path;
    }

    if (path === basePath || path.startsWith(`${basePath}/`)) {
        return path;
    }

    return `${basePath}${path}`;
}

export function stripBasePath(pathname: string) {
    if (!basePath) {
        return pathname;
    }

    if (pathname === basePath) {
        return "/";
    }

    if (pathname.startsWith(`${basePath}/`)) {
        return pathname.slice(basePath.length);
    }

    return pathname;
}

export function absoluteUrl(path: string) {
    return `${siteUrl}${withBasePath(path)}`;
}

export const gitConfig = {
    user: "0less-sh",
    repo: "badag",
    branch: "main",
};

const getImageUrl = createGetUrl(docsImageRoute);

export function getPageImageUrl(page: { slugs: string[]; locale?: string }) {
    const segments = [...page.slugs, "image.png"];

    return { segments, url: absoluteUrl(getImageUrl(segments, page.locale)) };
}
