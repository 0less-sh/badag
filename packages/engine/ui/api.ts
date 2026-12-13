// oxlint-disable anti-slop/no-unknown-parameters -- fetch JSON is the untrusted boundary; parse once here.
// oxlint-disable anti-slop/no-runtime-typeof -- fetch JSON is the untrusted boundary; parse once here.
// oxlint-disable anti-slop/no-known-value-widening -- the parsed JSON is intentionally unknown.
const errorMessage = (body: unknown, status: number): string => {
    if (
        typeof body === "object" &&
        body !== null &&
        "error" in body &&
        typeof body.error === "string"
    ) {
        return body.error;
    }

    return `Request failed (${status})`;
};

const request = async <ResponseBody>(
    path: string,
    init?: RequestInit
): Promise<ResponseBody> => {
    const response = await fetch(path, init);
    const text = await response.text();
    let body: unknown = null;

    if (text.length > 0) {
        try {
            body = JSON.parse(text);
        } catch {
            body = text;
        }
    }

    if (!response.ok) {
        throw new Error(errorMessage(body, response.status));
    }

    // SAFETY: the engine API is the producer of this response; each caller
    // names the DTO it requested.
    return body as ResponseBody;
};

export const api = {
    get: <ResponseBody>(path: string) => request<ResponseBody>(path),
    post: <ResponseBody>(path: string, body?: Record<string, unknown>) =>
        request<ResponseBody>(path, {
            body: body === undefined ? undefined : JSON.stringify(body),
            headers:
                body === undefined
                    ? undefined
                    : { "content-type": "application/json" },
            method: "POST",
        }),
};
