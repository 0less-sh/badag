/** Helpers for values that cross the open JSON and implementation boundary. */
// Values cross the implementation boundary untyped; these helpers establish
// the domain value before it is stored or compared.
// oxlint-disable anti-slop/no-runtime-typeof
// oxlint-disable anti-slop/no-unknown-parameters
export function errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

export function show(value: unknown): string {
    try {
        return JSON.stringify(value) ?? String(value);
    } catch {
        return String(value);
    }
}

export function jsonValue(value: unknown) {
    if (value === undefined) {
        return null;
    }

    try {
        return structuredClone(value);
    } catch {
        return String(value);
    }
}

export function selectionOf(key: string, value: unknown): readonly string[] {
    if (typeof value === "string") {
        return [value];
    }

    if (!Array.isArray(value)) {
        throw new TypeError(
            `Router "${key}" returned ${show(value)}; expected a string or an array of strings`
        );
    }

    const selection: string[] = [];

    for (const entry of value) {
        if (typeof entry !== "string") {
            throw new TypeError(
                `Router "${key}" returned ${show(value)}; every entry must be a string`
            );
        }

        selection.push(entry);
    }

    return selection;
}
// oxlint-enable anti-slop/no-runtime-typeof
// oxlint-enable anti-slop/no-unknown-parameters

// oxlint-disable anti-slop/no-runtime-typeof -- config is open JSON.
export function numberConfig(
    config: Record<string, unknown>,
    key: string,
    minimum: number
): number | undefined {
    const value = config[key];

    if (
        typeof value !== "number" ||
        !Number.isFinite(value) ||
        value < minimum
    ) {
        return;
    }

    return value;
}
// oxlint-enable anti-slop/no-runtime-typeof

export function booleanConfig(
    config: Record<string, unknown>,
    key: string
): boolean {
    return config[key] === true;
}

// A negative value marks an invalid config so the node fails when it runs.
// oxlint-disable anti-slop/no-runtime-typeof -- config is open JSON.
export function retriesOf(config: Record<string, unknown>): number {
    const value = config.retries;

    if (value === undefined) {
        return 0;
    }

    return typeof value === "number" && Number.isInteger(value) && value >= 0
        ? value
        : -1;
}
// oxlint-enable anti-slop/no-runtime-typeof
