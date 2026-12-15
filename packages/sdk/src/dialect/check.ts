/**
 * Dialect findings: rules the dialect vocabulary adds on top of the graph.
 *
 * `checkDialect` is pure and never throws. `check` composes it with the
 * structural findings so a caller can ask once whether a spec is fit to run.
 */

import { checkSpec } from "@badag/core";
import type { GraphFinding, GraphSpec, JsonValue } from "@badag/core";

import { dagKeyError } from "./keys";

/** Machine-readable categories for dialect findings. */
export const DIALECT_FINDING_CODE = {
    /** The DAG id does not follow the dialect's key convention. */
    InvalidDagId: "invalid-dag-id",
    /** A node key does not follow the dialect's key convention. */
    InvalidNodeKey: "invalid-node-key",
    /** A branch declares the same route label more than once. */
    DuplicateDeclaredBranch: "duplicate-declared-branch",
    /** A declared route label is empty or whitespace. */
    InvalidDeclaredBranch: "invalid-declared-branch",
    /** A declared route label has no outgoing edge carrying it. */
    UnroutedBranch: "unrouted-branch",
    /** An outgoing edge carries a label the branch never declared. */
    UndeclaredBranchTarget: "undeclared-branch-target",
    /** A labeled edge's label is not its target node key. */
    LabelKeyMismatch: "label-key-mismatch",
    /** A trigger targets the DAG that contains it. */
    SelfTrigger: "self-trigger",
} as const;

/** A category reported by `checkDialect`. */
export type DialectFindingCode =
    (typeof DIALECT_FINDING_CODE)[keyof typeof DIALECT_FINDING_CODE];

/** One dialect problem. */
export interface DialectFinding {
    readonly code: DialectFindingCode;
    readonly subjects: readonly string[];
    readonly message: string;
}

function outgoingLabels(
    spec: GraphSpec
): ReadonlyMap<string, ReadonlySet<string>> {
    const labels = new Map<string, Set<string>>();

    for (const edge of spec.edges) {
        if (edge.label === undefined) {
            continue;
        }

        const set = labels.get(edge.from);

        if (set === undefined) {
            labels.set(edge.from, new Set([edge.label]));

            continue;
        }

        set.add(edge.label);
    }

    return labels;
}

// `branches` is open JSON at runtime; these checks establish the domain value.
// oxlint-disable anti-slop/no-runtime-typeof
function branchFindings(
    key: string,
    branches: JsonValue,
    labels: ReadonlySet<string>,
    push: (finding: DialectFinding) => void
): void {
    if (!Array.isArray(branches)) {
        return;
    }

    const declared = new Set<string>();

    for (const value of branches) {
        if (typeof value !== "string" || value.trim().length === 0) {
            push({
                code: DIALECT_FINDING_CODE.InvalidDeclaredBranch,
                subjects: [key],
                message: `Branch "${key}" declares a route label that is not a non-empty string`,
            });

            continue;
        }

        if (declared.has(value)) {
            push({
                code: DIALECT_FINDING_CODE.DuplicateDeclaredBranch,
                subjects: [key, value],
                message: `Branch "${key}" declares route label "${value}" more than once`,
            });

            continue;
        }

        declared.add(value);
    }

    for (const label of declared) {
        if (!labels.has(label)) {
            push({
                code: DIALECT_FINDING_CODE.UnroutedBranch,
                subjects: [key, label],
                message: `Branch "${key}" declares route label "${label}" with no outgoing edge carrying it`,
            });
        }
    }

    for (const label of labels) {
        if (!declared.has(label)) {
            push({
                code: DIALECT_FINDING_CODE.UndeclaredBranchTarget,
                subjects: [key, label],
                message: `Branch "${key}" has an outgoing edge labeled "${label}" it never declared`,
            });
        }
    }
}
// oxlint-enable anti-slop/no-runtime-typeof

/**
 * Return every dialect problem in a spec, without throwing.
 */
export function checkDialect(spec: GraphSpec): readonly DialectFinding[] {
    const findings: DialectFinding[] = [];
    const seen = new Set<string>();

    const push = (finding: DialectFinding): void => {
        const id = `${finding.code}\u0000${finding.subjects.join("\u0000")}\u0000${finding.message}`;

        if (seen.has(id)) {
            return;
        }

        seen.add(id);
        findings.push(finding);
    };

    const dagProblem = dagKeyError("DAG id", spec.key);

    if (dagProblem !== undefined) {
        push({
            code: DIALECT_FINDING_CODE.InvalidDagId,
            subjects: [spec.key],
            message: dagProblem,
        });
    }

    const labels = outgoingLabels(spec);

    for (const edge of spec.edges) {
        if (edge.label === undefined || edge.label === edge.to) {
            continue;
        }

        push({
            code: DIALECT_FINDING_CODE.LabelKeyMismatch,
            subjects: [edge.from, edge.to, edge.label],
            message: `Edge "${edge.from}" -> "${edge.to}" carries label "${edge.label}"; a route label must equal the target node key "${edge.to}"`,
        });
    }

    for (const node of spec.nodes) {
        const keyProblem = dagKeyError("Node key", node.key);

        if (keyProblem !== undefined) {
            push({
                code: DIALECT_FINDING_CODE.InvalidNodeKey,
                subjects: [node.key],
                message: keyProblem,
            });
        }

        const { branches } = node.config;

        if (branches !== undefined) {
            branchFindings(
                node.key,
                branches,
                labels.get(node.key) ?? new Set(),
                push
            );
        }

        if (node.type === "trigger" && node.config.dagId === spec.key) {
            push({
                code: DIALECT_FINDING_CODE.SelfTrigger,
                subjects: [node.key, spec.key],
                message: `Trigger "${node.key}" cannot target its own DAG "${spec.key}"`,
            });
        }
    }

    return findings;
}

/**
 * Return the structural findings followed by the dialect findings.
 */
export function check(
    spec: GraphSpec
): readonly (GraphFinding | DialectFinding)[] {
    return [...checkSpec(spec), ...checkDialect(spec)];
}
