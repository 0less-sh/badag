/**
 * The dialect's DAG builder: the graph builder plus `>>` / `<<` notation.
 *
 * Parsing is a dialect concern. It resolves labels, registers definitions, and
 * submits one transaction, so a rejected expression changes nothing.
 *
 * Metadata travels on the builder rather than in its own registration object,
 * so a DAG is one value from declaration to `build()`.
 */

import { canonicalStringify, DAG } from "@badag/core";
import type { AnyNodeDefinition, GraphEdge } from "@badag/core";

import type { DagMeta, DagSchedule } from "../registry/types";
import { assertDagKey } from "./keys";
import { parseNotation } from "./notation";
import type { WiringOperand } from "./notation";

const ROUTER_TYPES: ReadonlySet<string> = new Set(["branch", "short_circuit"]);

/**
 * A DAG with bitshift wiring notation and registration metadata.
 *
 * Everything else is inherited from `@badag/core`; `parse` and the metadata
 * getters are the only dialect additions to the builder.
 */
export class DialectDAG<Key extends string = string> extends DAG<Key> {
    readonly #description: string | undefined;
    readonly #schedule: DagSchedule | readonly DagSchedule[] | undefined;
    readonly #defaultInput: Readonly<Record<string, unknown>> | undefined;

    constructor(key: Key, meta: DagMeta = {}) {
        super(key);

        assertDagKey("DAG id", key);

        const { schedule } = meta;

        if (schedule !== undefined) {
            for (const entry of Array.isArray(schedule)
                ? schedule
                : [schedule]) {
                if (entry.cron.trim().length === 0) {
                    throw new Error(
                        "A DAG schedule must declare a non-empty cron expression"
                    );
                }
            }
        }

        this.#description = meta.description?.trim() || undefined;
        this.#schedule = schedule;
        this.#defaultInput = meta.defaultInput;
    }

    /** The declared description, when one was given. */
    get description(): string | undefined {
        return this.#description;
    }

    /** The declared recurring schedule, when one was given. */
    get schedule(): DagSchedule | readonly DagSchedule[] | undefined {
        return this.#schedule;
    }

    /** Input the catalog falls back to when a run declares none. */
    get defaultInput(): Readonly<Record<string, unknown>> | undefined {
        return this.#defaultInput;
    }

    /**
     * Wire nodes with bitshift notation.
     *
     * dag.parse`${a} >> ${b} >> ${c}`          => a -> b -> c
     * dag.parse`${a} >> ${b} << ${c}`          => a -> b, c -> b
     * dag.parse`${route} >> ${[us, eu]}`       => labeled edges us and eu
     *
     * An edge out of a router carries the target's key as its label; every
     * other edge is unlabeled. A route label is therefore always a node key.
     *
     * The call is transactional: a rejected operand, label, edge, or duplicate
     * leaves the DAG unchanged. A definition already registered is reused only
     * when its type, config, and implementation match; the same expression may
     * therefore be repeated across statements.
     */
    parse(
        segments: TemplateStringsArray,
        ...operands: readonly WiringOperand[]
    ): this {
        const parsed = parseNotation(this.key, segments, operands);
        const edges: GraphEdge[] = [];

        for (const step of parsed.steps) {
            for (const source of step.from) {
                const router = ROUTER_TYPES.has(source.type);

                for (const target of step.to) {
                    const graphEdge: GraphEdge = {
                        from: source.key,
                        to: target.key,
                    };

                    edges.push(
                        router ? { ...graphEdge, label: target.key } : graphEdge
                    );
                }
            }
        }

        this._apply({
            nodes: this.#freshDefinitions(parsed.operands),
            edges,
        });

        return this;
    }

    /**
     * Return the definitions this expression actually adds.
     *
     * A key already registered is accepted only when the same definition is
     * supplied again; anything else throws the duplicate error.
     */
    #freshDefinitions(
        operands: readonly AnyNodeDefinition[]
    ): readonly AnyNodeDefinition[] {
        const unique = new Map<string, AnyNodeDefinition>();

        for (const definition of operands) {
            const previous = unique.get(definition.key);

            if (previous !== undefined && previous !== definition) {
                throw new Error(
                    `Node "${definition.key}" is used with two different definitions in one expression`
                );
            }

            unique.set(definition.key, definition);
        }

        const fresh: AnyNodeDefinition[] = [];

        for (const definition of unique.values()) {
            const node = this._node(definition.key);

            if (node === undefined) {
                fresh.push(definition);

                continue;
            }

            const same =
                node.type === definition.type &&
                this.resolve(definition.key) === definition.implementation &&
                canonicalStringify(node.config) ===
                    canonicalStringify(definition.config);

            if (!same) {
                throw new Error(
                    `Node "${definition.key}" is already declared in DAG "${this.key}" with a different definition`
                );
            }
        }

        return fresh;
    }
}

/**
 * Declare a DAG from an id, optional metadata, and bitshift wiring.
 *
 * ```ts
 * export const pricing = dag("daily-pricing", {
 *     description: "Prices the daily vendor drop",
 * })
 *     .parse`${sourceReady} >> ${extract} >> ${route}`
 *     .parse`${route} >> ${[us, eu]}`;
 * ```
 */
export const dag = <const Key extends string>(
    key: Key,
    meta: DagMeta = {}
): DialectDAG<Key> => new DialectDAG(key, meta);
