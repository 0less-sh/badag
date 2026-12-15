import { describe, expect, it } from "vite-plus/test";

import { layoutGraph } from "./graph.ts";

const nodes = [
    { config: {}, key: "source", type: "sensor" },
    { config: {}, key: "extract", type: "task" },
    { config: {}, key: "publish", type: "task" },
] as const;

describe(layoutGraph, () => {
    it("places a chain in left-to-right columns", () => {
        const layout = layoutGraph({
            edges: [
                { from: "source", to: "extract" },
                { from: "extract", to: "publish" },
            ],
            nodes,
        });

        const byKey = new Map(layout.nodes.map((node) => [node.key, node]));

        expect([layout.nodes.length, layout.edges.length]).toStrictEqual([
            3, 2,
        ]);
        expect(byKey.get("source")?.x).toBeLessThan(
            byKey.get("extract")?.x ?? 0
        );
        expect(byKey.get("extract")?.x).toBeLessThan(
            byKey.get("publish")?.x ?? 0
        );
        expect(layout.edges).toMatchObject([
            { from: "source", to: "extract" },
            { from: "extract", to: "publish" },
        ]);
        expect(layout.width > 0 && layout.height > 0).toBeTruthy();
    });

    it("stages a fan-out after its upstream node", () => {
        const layout = layoutGraph({
            edges: [
                { from: "source", to: "extract" },
                { from: "source", to: "publish" },
            ],
            nodes,
        });

        const byKey = new Map(layout.nodes.map((node) => [node.key, node]));

        expect(byKey.get("extract")?.x).toBe(byKey.get("publish")?.x);
        expect(byKey.get("source")?.x).toBeLessThan(
            byKey.get("extract")?.x ?? 0
        );
        expect(byKey.get("extract")?.y).not.toBe(byKey.get("publish")?.y);
    });

    it("ignores edges whose endpoints are not in the node list", () => {
        const layout = layoutGraph({
            edges: [{ from: "source", to: "missing" }],
            nodes,
        });

        expect(layout.nodes).toHaveLength(3);
        expect(layout.edges).toHaveLength(0);
    });

    it("returns an empty layout for an empty graph", () => {
        expect(layoutGraph({ edges: [], nodes: [] })).toStrictEqual({
            edges: [],
            height: 0,
            nodes: [],
            width: 0,
        });
    });
});
