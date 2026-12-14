/**
 * Registration-time checks: what the engine needs beyond a valid graph.
 *
 * `check()` in `@badag/sdk` proves the spec is well-formed. This proves the
 * engine can execute it: every node that needs code has it, the preset keys the
 * runtime reads are present and well-typed, and every trigger targets a DAG
 * this Worker registers. Without this pass each problem surfaces only as a
 * failed node inside a live run.
 */

import type { BuiltDAG, DagRegistry } from "@badag/sdk";

import {
    LIST_NODE_ROLE,
    LIST_TRIGGER_RULE,
} from "./db/orchestrator/constants.ts";
import { numberConfig, retriesOf, show } from "./runtime/values.ts";

const NODE_ROLES: ReadonlySet<string> = new Set(LIST_NODE_ROLE);

const TRIGGER_RULES: ReadonlySet<string> = new Set(LIST_TRIGGER_RULE);

// Node config is open JSON; these checks establish the domain value.
// oxlint-disable anti-slop/no-runtime-typeof
function configProblems(
    built: BuiltDAG,
    node: BuiltDAG["spec"]["nodes"][number],
    knownDags: ReadonlyMap<string, unknown>
): string[] {
    const { config, key, type } = node;
    const problems: string[] = [];

    if (config.role !== undefined && !NODE_ROLES.has(String(config.role))) {
        problems.push(
            `has role ${show(config.role)}; expected one of ${LIST_NODE_ROLE.join(", ")}`
        );
    }

    if (
        config.triggerRule !== undefined &&
        !TRIGGER_RULES.has(String(config.triggerRule))
    ) {
        problems.push(
            `has trigger rule ${show(config.triggerRule)}; expected one of ${LIST_TRIGGER_RULE.join(", ")}`
        );
    }

    if (retriesOf(config) < 0) {
        problems.push(
            `has retries ${show(config.retries)}; expected a non-negative integer`
        );
    }

    // Mirrors `executeNode`: the three preset types route to their own waiter
    // path before any role switch, so only they escape the implementation
    // requirement.
    switch (type) {
        case "delay": {
            if (numberConfig(config, "durationMs", 0) === undefined) {
                problems.push(
                    `is a delay without a finite non-negative durationMs`
                );
            }

            break;
        }

        case "sensor": {
            if (!built.implementations.has(key)) {
                problems.push("is a sensor without a predicate implementation");
            }

            const interval = numberConfig(config, "pollIntervalMs", 0);

            if (
                config.pollIntervalMs !== undefined &&
                (interval === undefined || interval === 0)
            ) {
                problems.push(
                    `has pollIntervalMs ${show(config.pollIntervalMs)}; expected a positive number`
                );
            }

            break;
        }

        case "trigger": {
            const { dagId } = config;

            if (typeof dagId !== "string" || dagId.length === 0) {
                problems.push("is a trigger without a dagId");
            } else if (!knownDags.has(dagId)) {
                problems.push(`triggers unknown DAG "${dagId}"`);
            }

            break;
        }

        default: {
            if (!built.implementations.has(key)) {
                problems.push(
                    "has no implementation; the engine has no code to run it"
                );
            }
        }
    }

    return problems.map((problem) => `node "${key}" ${problem}`);
}
// oxlint-enable anti-slop/no-runtime-typeof

/**
 * Throw unless every registered DAG can run.
 *
 * Runs once, at module load, before the registry is installed, so a Worker
 * with an unrunnable DAG never serves a request.
 */
export function validateRegistry(registry: DagRegistry): void {
    const problems: string[] = [];

    for (const entry of registry.list) {
        for (const node of entry.built.spec.nodes) {
            for (const problem of configProblems(
                entry.built,
                node,
                registry.byKey
            )) {
                problems.push(`DAG "${entry.key}": ${problem}`);
            }
        }
    }

    if (problems.length > 0) {
        throw new Error(
            `Registered DAGs cannot run:\n${problems.map((problem) => `- ${problem}`).join("\n")}`
        );
    }
}
