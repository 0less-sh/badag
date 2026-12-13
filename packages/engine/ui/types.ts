export interface Finding {
    readonly code: string;
    readonly message: string;
    readonly subjects?: readonly string[];
}

export interface DagSummary {
    readonly key: string;
    readonly description: string;
    readonly revision: string;
    readonly nodes: number;
    readonly edges: number;
    readonly findings: readonly Finding[];
    readonly schedule?: unknown;
}

export interface RunRecord {
    readonly id: number;
    readonly dagKey: string;
    readonly description: string | null;
    readonly status: string;
    readonly triggerType: string;
    readonly startedAt: string | number | null;
    readonly finishedAt: string | number | null;
    readonly error: string | null;
    readonly input?: unknown;
    readonly output?: unknown;
}

export interface NodeRecord {
    readonly key: string;
    readonly status: string;
    readonly type?: string;
    readonly output?: unknown;
    readonly error?: string | null;
    readonly attempt?: number;
}

export interface EventRecord {
    readonly id?: number;
    readonly type: string;
    readonly message: string;
    readonly createdAt?: string | number | null;
}

export interface Snapshot {
    readonly run: RunRecord;
    readonly nodes: readonly NodeRecord[];
    readonly events: readonly EventRecord[];
}

export interface RunDetail {
    readonly run: RunRecord;
    readonly workflow: Snapshot | null;
}

export interface ApiError {
    readonly error: string;
}
