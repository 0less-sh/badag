import type { BuiltDAG } from "@badag/core";

import { check } from "../dialect/check";
import type {
    DagBuilder,
    DagRegistry,
    DagsInput,
    RegisteredDag,
} from "./types";

const REGISTRY_KEY = Symbol.for("badag.dag-registry");

interface RegistryStore {
    [REGISTRY_KEY]?: DagRegistry;
}

// SAFETY: `globalThis` is the shared isolate object; the symbol-keyed slot only
// holds this module's `DagRegistry` value.
const store = globalThis as typeof globalThis & RegistryStore;

const isBuilder = (value: unknown): value is DagBuilder =>
    typeof value === "object" &&
    value !== null &&
    "key" in value &&
    typeof value.key === "string" &&
    "build" in value &&
    typeof value.build === "function";

// oxlint-disable anti-slop/no-runtime-typeof -- registry input is unparsed module data.
const isBuilt = (value: unknown): value is BuiltDAG => {
    if (typeof value !== "object" || value === null) {
        return false;
    }

    if (!("spec" in value) || !("implementations" in value)) {
        return false;
    }

    const { spec } = value;

    return (
        typeof spec === "object" &&
        spec !== null &&
        "revision" in spec &&
        typeof spec.revision === "string"
    );
};

interface Candidate {
    readonly label: string;
    readonly value: DagBuilder | BuiltDAG;
}

// oxlint-disable-next-line anti-slop/no-unknown-parameters -- registry input is unparsed module data.
const collect = (value: unknown, label: string, out: Candidate[]): void => {
    if (Array.isArray(value)) {
        for (const [index, entry] of value.entries()) {
            collect(entry, `${label}[${index}]`, out);
        }

        return;
    }

    if (isBuilder(value) || isBuilt(value)) {
        out.push({ label, value });

        return;
    }

    if (typeof value !== "object" || value === null) {
        throw new TypeError(`${label} is not a DAG builder or built DAG`);
    }

    for (const [key, entry] of Object.entries(value)) {
        if (key === "default" || key === "__esModule") {
            continue;
        }

        collect(entry, `${label}.${key}`, out);
    }
};

// oxlint-enable anti-slop/no-runtime-typeof

const assertCheckable = (built: BuiltDAG): void => {
    const findings = check(built.spec);

    if (findings.length > 0) {
        throw new Error(
            `DAG "${built.spec.key}" has validation findings:\n${findings
                .map((finding) => `- ${finding.code}: ${finding.message}`)
                .join("\n")}`
        );
    }
};

const toRegistered = (candidate: Candidate): RegisteredDag => {
    const { value } = candidate;

    if ("implementations" in value) {
        assertCheckable(value);

        return Object.freeze({
            built: value,
            defaultInput: undefined,
            description: "",
            key: value.spec.key,
            schedule: undefined,
        });
    }

    const built = value.build();

    assertCheckable(built);

    return Object.freeze({
        built,
        defaultInput: value.defaultInput,
        description: value.description ?? "",
        key: built.spec.key,
        schedule: value.schedule,
    });
};

/** Compile a module namespace, array, or single DAG into an immutable registry. */
export function compileDags(input: DagsInput): DagRegistry {
    const candidates: Candidate[] = [];

    collect(input, "dags", candidates);

    if (candidates.length === 0) {
        throw new Error("compileDags() received no DAG exports");
    }

    const list: RegisteredDag[] = [];
    const byKey = new Map<string, RegisteredDag>();

    for (const candidate of candidates) {
        const entry = toRegistered(candidate);
        const duplicate = byKey.get(entry.key);

        if (duplicate !== undefined) {
            throw new Error(`Duplicate DAG key "${entry.key}"`);
        }

        byKey.set(entry.key, entry);
        list.push(entry);
    }

    return Object.freeze({
        byKey,
        list: Object.freeze(list),
    });
}

/** Install the registry read by the statically exported Durable Objects. */
export function installRegistry(registry: DagRegistry): void {
    store[REGISTRY_KEY] = registry;
}

/** The compiler's output for this Worker isolate. */
export function getRegistry(): DagRegistry {
    const registry = store[REGISTRY_KEY];

    if (registry === undefined) {
        throw new Error(
            "No DAG registry is installed in this Worker; call runtime({ dags }) in the entrypoint first"
        );
    }

    return registry;
}
