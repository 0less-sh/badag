const HOST_HEADER_PATTERN =
    /^(?:[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?|\[[0-9A-Fa-f:]+\])(?::\d{1,5})?$/u;

/**
 * The origin this Worker request arrived on.
 *
 * Cloudflare proxies and local Vite proxies may preserve the browser's Host
 * header while the Worker's URL uses the upstream port; both describe the same
 * deployment, so prefer the validated Host header when it is present.
 */
export const requestOrigin = (request: Request): string => {
    const url = new URL(request.url);
    const host = request.headers.get("host");

    if (host !== null && HOST_HEADER_PATTERN.test(host)) {
        try {
            return new URL(`${url.protocol}//${host}`).origin;
        } catch {
            // Fall back to the request URL when Host is malformed.
        }
    }

    return url.origin;
};

/**
 * Check a browser Origin header against this request's origin.
 *
 * Requests without an Origin header (non-browser clients) pass; browser
 * requests must match the origin they were sent to.
 */
export const isTrustedRequestOrigin = (
    request: Request,
    origin: string | null
): boolean => {
    if (origin === null) {
        return true;
    }

    if (origin === "null") {
        return false;
    }

    return origin === requestOrigin(request);
};
