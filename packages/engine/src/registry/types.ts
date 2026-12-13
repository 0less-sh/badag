import type { BuiltDAG } from "@badag/core";
import type { AirflowDAG } from "@badag/dialect-airflow";

/** A cron-style recurring schedule attached to a DAG registration. */
export interface DagSchedule {
    readonly cron: string;
    /** IANA timezone. Defaults to UTC. */
    readonly timezone?: string;
    /**
     * What to do when the scheduler wakes after missing slots.
     * `skip` records the miss without firing, `latest` fires the most recent
     * missed slot, and `all` fires every missed slot.
     */
    readonly catchUp?: "skip" | "latest" | "all";
    readonly input?: Readonly<Record<string, unknown>>;
}

/** Metadata attached by `defineDag`. */
export interface DagMeta {
    readonly description?: string;
    readonly schedule?: DagSchedule | readonly DagSchedule[];
    readonly defaultInput?: Readonly<Record<string, unknown>>;
}

/** A DAG plus the registration metadata the engine needs. */
export interface DagRegistration {
    readonly badagDagRegistration: true;
    readonly dag: AirflowDAG | BuiltDAG;
    readonly description: string;
    readonly schedule?: DagSchedule | readonly DagSchedule[];
    readonly defaultInput?: Readonly<Record<string, unknown>>;
}

/** One compiled DAG, ready for catalog registration and execution. */
export interface RegisteredDag {
    readonly key: string;
    readonly description: string;
    readonly schedule?: DagSchedule | readonly DagSchedule[];
    readonly defaultInput?: Readonly<Record<string, unknown>>;
    readonly built: BuiltDAG;
    readonly findings: readonly {
        readonly code: string;
        readonly subjects: readonly string[];
        readonly message: string;
    }[];
}

/** Every runnable DAG, indexed by its declared key. */
export interface DagRegistry {
    readonly list: readonly RegisteredDag[];
    readonly byKey: ReadonlyMap<string, RegisteredDag>;
}

export type DagExport = DagRegistration | AirflowDAG | BuiltDAG;

/** The value exported by a starter's `src/dags` barrel. */
export type DagsInput =
    | DagExport
    | readonly DagExport[]
    | Readonly<Record<string, DagExport>>;
