import type { BuiltDAG } from "@badag/core";
import { check } from "@badag/dialect-airflow";
import type { AirflowDAG } from "@badag/dialect-airflow";

import type {
    DagMeta,
    DagRegistration,
    DagRegistry,
    DagsInput,
    RegisteredDag,
} from "./types.ts";

const REGISTRY_KEY = Symbol.for("badag.engine.registry");
const REGISTRATION_KEY = "badagDagRegistration";

interface RegistryStore {
    [REGISTRY_KEY]?: DagRegistry;
}

// SAFETY: `globalThis` is the shared isolate object; the symbol-keyed slot only
// holds this module's `DagRegistry` value.
const store = globalThis as typeof globalThis & RegistryStore;

/** Attach registration metadata without changing the DAG builder. */
export function defineDag(
    dag: AirflowDAG | BuiltDAG,
    meta: DagMeta = {}
): DagRegistration {
    const description = meta.description?.trim() ?? "";
    const { schedule } = meta;

    if (schedule !== undefined) {
        for (const entry of Array.isArray(schedule) ? schedule : [schedule]) {
            if (entry.cron.trim().length === 0) {
                throw new Error(
                    "A DAG schedule must declare a non-empty cron expression"
                );
            }
        }
    }

    return Object.freeze({
        [REGISTRATION_KEY]: true as const,
        dag,
        defaultInput: meta.defaultInput,
        description,
        schedule,
    });
}

// oxlint-disable anti-slop/no-runtime-typeof -- registry input is unparsed module data.
const isRegistration = (value: unknown): value is DagRegistration => {
    if (typeof value !== "object" || value === null) {
        return false;
    }

    // SAFETY: the preceding check proves an object; reading an absent string
    // key yields `undefined`, which is not `true`.
    return (value as Record<string, unknown>)[REGISTRATION_KEY] === true;
};

const isBuilder = (value: unknown): value is AirflowDAG =>
    typeof value === "object" &&
    value !== null &&
    "key" in value &&
    typeof value.key === "string" &&
    "build" in value &&
    typeof value.build === "function";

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
    readonly value: unknown;
}

// oxlint-disable-next-line anti-slop/no-unknown-parameters -- registry input is unparsed module data.
const collect = (value: unknown, label: string, out: Candidate[]): void => {
    if (Array.isArray(value)) {
        for (const [index, entry] of value.entries()) {
            collect(entry, `${label}[${index}]`, out);
        }

        return;
    }

    if (isRegistration(value) || isBuilder(value) || isBuilt(value)) {
        out.push({ label, value });

        return;
    }

    if (typeof value !== "object" || value === null) {
        throw new TypeError(
            `${label} is not a DAG registration, builder, or built DAG`
        );
    }

    for (const [key, entry] of Object.entries(value)) {
        if (key === "default" || key === "__esModule") {
            continue;
        }

        collect(entry, `${label}.${key}`, out);
    }
};

// oxlint-enable anti-slop/no-runtime-typeof

const toRegistered = (candidate: Candidate): RegisteredDag => {
    const registration = isRegistration(candidate.value)
        ? candidate.value
        : undefined;

    const value = registration?.dag ?? candidate.value;

    if (!isBuilder(value) && !isBuilt(value)) {
        throw new TypeError(
            `${candidate.label} is not a DAG builder or built DAG`
        );
    }

    const built = isBuilt(value) ? value : value.build();
    const findings = check(built.spec);

    if (findings.length > 0) {
        throw new Error(
            `DAG "${built.spec.key}" has validation findings:\n${findings
                .map((finding) => `- ${finding.code}: ${finding.message}`)
                .join("\n")}`
        );
    }

    return Object.freeze({
        built,
        defaultInput: registration?.defaultInput,
        description: registration?.description ?? "",
        findings,
        key: built.spec.key,
        schedule: registration?.schedule,
    });
};

/** Compile a module namespace, array, or single DAG into an immutable registry. */
export function compileDags(input: DagsInput): DagRegistry {
    const candidates: Candidate[] = [];

    collect(input, "dags", candidates);

    if (candidates.length === 0) {
        throw new Error("engine({ dags }) received no DAG exports");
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
            "engine({ dags }) has not run in this Worker; add it to the entrypoint before using the engine"
        );
    }

    return registry;
}
