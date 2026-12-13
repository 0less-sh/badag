import { oc, type as contractType } from "@orpc/contract";
import type { ContractRouterClient } from "@orpc/contract";
import { type } from "arktype";

import type { DagRunRecord } from "../runtime/catalog.ts";
import type { DagDetail, DagSummary, RunView } from "./types.ts";

const dagKeyInput = type({ key: "string" });

const runIdInput = type({ id: "number.integer" });

const createRunInput = type({
    "input?": "Record<string, unknown>",
    key: "string",
});

const listRunsInput = type({ "dagKey?": "string" });

const notFound = { NOT_FOUND: {} } as const;

/**
 * The engine's public RPC contract.
 *
 * Every procedure is mounted under `/api` and served by the RPC handler.
 * Clients use `@orpc/client` with this contract for end-to-end types.
 */
export const contract = oc.router({
    dags: {
        get: oc
            .input(dagKeyInput)
            .output(contractType<DagDetail>())
            .errors(notFound),
        list: oc.output(contractType<readonly DagSummary[]>()),
    },
    runs: {
        cancel: oc
            .input(runIdInput)
            .output(contractType<RunView>())
            .errors(notFound),
        create: oc
            .input(createRunInput)
            .output(contractType<RunView>())
            .errors({
                INTERNAL_SERVER_ERROR: {
                    data: type({ runId: "number.integer" }),
                },
                ...notFound,
            }),
        get: oc
            .input(runIdInput)
            .output(contractType<RunView>())
            .errors(notFound),
        list: oc
            .input(listRunsInput)
            .output(contractType<readonly DagRunRecord[]>()),
    },
});

/** A typed client for this contract. */
export type EngineClient<
    ClientContext extends Record<never, never> = Record<never, never>,
> = ContractRouterClient<typeof contract, ClientContext>;

export type { DagDetail, DagSummary, RunView } from "./types.ts";

export type { DagRunRecord } from "../runtime/catalog.ts";

export type { DagSchedule, GraphSpec } from "@badag/sdk";

export type { WorkflowSnapshot } from "../runtime/types.ts";
