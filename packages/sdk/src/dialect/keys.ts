/**
 * Identifier conventions the dialect enforces.
 *
 * The rule applies to DAG ids and node keys: Unicode letters and numbers,
 * underscore, dot, and dash, at most 250 characters. In the dialect a route
 * label names a target node key, so declared labels must be present; the
 * label-key match itself is checked by `checkDialect`.
 */

/** The dialect's maximum key length. */
export const DAG_KEY_MAX_LENGTH = 250;

/** The dialect's key pattern: letters, numbers, "_", ".", and "-". */
// oxlint-disable-next-line typescript/no-inferrable-types -- isolatedDeclarations requires the annotation
export const DAG_KEY_PATTERN: RegExp = /^[\p{L}\p{N}_.-]+$/u;

/**
 * The problem with a key, or `undefined` when it follows the convention.
 *
 * `label` names the value in the message ("DAG id", "Node key"). Keys are
 * matched as given, so callers that trim must do so before calling.
 */
export function dagKeyError(label: string, value: string): string | undefined {
    if (value.trim() === "") {
        return `${label} cannot be empty`;
    }

    if (value.length > DAG_KEY_MAX_LENGTH) {
        return `${label} "${value}" must be at most ${DAG_KEY_MAX_LENGTH} characters`;
    }

    if (!DAG_KEY_PATTERN.test(value)) {
        return `${label} "${value}" must use letters, numbers, ".", "-", or "_"`;
    }

    return undefined;
}

/** Whether a value follows the dialect's key convention. */
export function isDagKey(value: string): boolean {
    return dagKeyError("Key", value) === undefined;
}

/** Validate a value against the dialect's key convention. */
export function assertDagKey(label: string, value: string): void {
    const error = dagKeyError(label, value);

    if (error !== undefined) {
        throw new Error(error);
    }
}

/**
 * Validate a route label's presence.
 *
 * A route label names a target node key in the dialect; whether an outgoing
 * edge actually matches it is a dialect finding, not a construction error.
 */
export function assertRouteLabel(label: string): void {
    if (label.trim() === "") {
        throw new Error("Route label cannot be empty");
    }
}
