import { createGraph as createRawGraph } from "@badag/core";
import type { GraphEdge, GraphNodeInput, GraphSpec } from "@badag/core";
import { describe, expect, it } from "vite-plus/test";

import { DIALECT_FINDING_CODE, check, checkDialect } from "./check";
import { dag } from "./dag";
import { branch, task, trigger } from "./presets";

function rawSpec(
    nodes: readonly GraphNodeInput[],
    edges: readonly GraphEdge[] = [],
    key = "etl"
): GraphSpec {
    const graph = createRawGraph(key);

    graph._apply({ nodes, edges });

    return graph.spec();
}

describe("dialect findings", () => {
    it("returns nothing for a clean graph", () => {
        const etl = dag("etl");

        const a = task("extract", { run: () => 1 });
        const b = task("load", { run: () => 2 });

        expect(etl.parse`${a} >> ${b}`).toBe(etl);

        expect(check(etl.spec())).toStrictEqual([]);
    });

    it("reports an invalid DAG id", () => {
        const findings = checkDialect(rawSpec([], [], "bad id"));

        expect(findings.map((finding) => finding.code)).toStrictEqual([
            DIALECT_FINDING_CODE.InvalidDagId,
        ]);
    });

    it("reports an invalid node key", () => {
        const findings = checkDialect(
            rawSpec([{ key: "bad key", type: "task" }])
        );

        expect(findings.map((finding) => finding.code)).toStrictEqual([
            DIALECT_FINDING_CODE.InvalidNodeKey,
        ]);
    });

    it("reports every branch problem in one pass", () => {
        const findings = checkDialect(
            rawSpec(
                [
                    {
                        key: "route",
                        type: "branch",
                        config: {
                            role: "router",
                            branches: ["us", "us", "", "eu"],
                        },
                    },
                    { key: "us", type: "task" },
                    { key: "apac", type: "task" },
                ],
                [
                    { from: "route", to: "us", label: "us" },
                    { from: "route", to: "apac", label: "apac" },
                ]
            )
        );

        expect(
            findings.map((finding) => finding.code).toSorted()
        ).toStrictEqual(
            [
                DIALECT_FINDING_CODE.DuplicateDeclaredBranch,
                DIALECT_FINDING_CODE.InvalidDeclaredBranch,
                DIALECT_FINDING_CODE.UndeclaredBranchTarget,
                DIALECT_FINDING_CODE.UnroutedBranch,
            ].toSorted()
        );
    });

    it("reports a self trigger", () => {
        const nightly = dag("nightly");
        nightly.add(trigger("launch", { dagId: "nightly" }));

        const findings = checkDialect(nightly.spec());

        expect(findings).toStrictEqual([
            {
                code: DIALECT_FINDING_CODE.SelfTrigger,
                subjects: ["launch", "nightly"],
                message: 'Trigger "launch" cannot target its own DAG "nightly"',
            },
        ]);
    });

    it("composes structural findings with dialect findings", () => {
        const spec: GraphSpec = {
            specVersion: 1,
            key: "bad id",
            revision: "test",
            nodes: [
                { key: "a", type: "task", config: {} },
                { key: "b", type: "task", config: {} },
            ],
            edges: [
                { from: "a", to: "b" },
                { from: "b", to: "a" },
            ],
        };

        const codes = check(spec).map((finding) => finding.code);

        expect(codes).toContain("cycle");
        expect(codes).toContain(DIALECT_FINDING_CODE.InvalidDagId);
    });

    it("reports a label that is not the target node key", () => {
        const findings = checkDialect(
            rawSpec(
                [
                    {
                        key: "route",
                        type: "branch",
                        config: { branches: ["us"] },
                    },
                    { key: "process-us", type: "task" },
                ],
                [{ from: "route", to: "process-us", label: "us" }]
            )
        );

        expect(findings).toStrictEqual([
            {
                code: DIALECT_FINDING_CODE.LabelKeyMismatch,
                subjects: ["route", "process-us", "us"],
                message:
                    'Edge "route" -> "process-us" carries label "us"; a route label must equal the target node key "process-us"',
            },
        ]);
    });

    it("accepts a branch that routes exactly its declared labels", () => {
        const pricing = dag("pricing");

        const route = branch("route", {
            branches: ["us", "eu"] as const,
            choose: () => "us",
        });

        const us = task("us", { run: () => 1 });
        const eu = task("eu", { run: () => 2 });

        expect(pricing.parse`${route} >> ${[us, eu]}`).toBe(pricing);

        expect(checkDialect(pricing.spec())).toStrictEqual([]);
    });
});
