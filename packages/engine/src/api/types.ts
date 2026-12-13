import type { DagSchedule, GraphSpec, RegisteredDag } from "@badag/sdk";

import type { DagRunRecord } from "../runtime/catalog.ts";
import type { WorkflowSnapshot } from "../runtime/types.ts";

/** One runnable DAG, without its full spec. */
export interface DagSummary {
    readonly key: string;
    readonly description: string;
    readonly nodes: number;
    readonly edges: number;
    readonly revision: string;
    readonly schedule?: DagSchedule | readonly DagSchedule[];
    readonly findings: RegisteredDag["findings"];
}

/** One runnable DAG plus its compiled spec. */
export interface DagDetail {
    readonly key: string;
    readonly description: string;
    readonly schedule?: DagSchedule | readonly DagSchedule[];
    readonly findings: RegisteredDag["findings"];
    readonly spec: GraphSpec;
}

/** A catalog run plus the orchestrator snapshot, when one exists. */
export interface RunView {
    readonly run: DagRunRecord;
    readonly workflow: WorkflowSnapshot | null;
}
