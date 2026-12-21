import type { BuiltDAG } from "@badag/core";

/** Registration metadata a DAG declares alongside its id. */
export interface DagMeta {
    readonly description?: string;
    readonly defaultInput?: Readonly<Record<string, unknown>>;
}

/**
 * A DAG builder the runtime can compile.
 *
 * Structural on purpose: dialects and hosts may expose their own builder
 * class. The runtime needs only the key, the immutable build result, and the
 * optional metadata the builder was declared with.
 */
export interface DagBuilder {
    readonly key: string;
    readonly build: () => BuiltDAG;
    readonly description?: string;
    readonly defaultInput?: Readonly<Record<string, unknown>>;
}

/** One compiled DAG, ready for catalog registration and execution. */
export interface RegisteredDag {
    readonly key: string;
    readonly description: string;
    readonly defaultInput?: Readonly<Record<string, unknown>>;
    readonly built: BuiltDAG;
}

/** Every runnable DAG, indexed by its declared key. */
export interface DagRegistry {
    readonly list: readonly RegisteredDag[];
    readonly byKey: ReadonlyMap<string, RegisteredDag>;
}

export type DagExport = DagBuilder | BuiltDAG;

/** The value exported by a host's `dags` barrel. */
export type DagsInput =
    | DagExport
    | readonly DagExport[]
    | Readonly<Record<string, DagExport>>;
