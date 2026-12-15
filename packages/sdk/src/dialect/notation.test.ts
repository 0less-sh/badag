import { describe, expect, it } from "vite-plus/test";

import { dag } from "./dag";
import { branch, task } from "./presets";

describe("notation", () => {
    it("chains unlabeled edges between compute nodes", () => {
        const etl = dag("etl");
        const extract = task("extract", { run: () => "raw" });
        const transform = task("transform", { run: () => "clean" });
        const load = task("load", { run: () => "stored" });

        expect(etl.parse`${extract} >> ${transform} >> ${load}`).toBe(etl);

        expect(etl.spec().edges).toStrictEqual([
            { from: "extract", to: "transform" },
            { from: "transform", to: "load" },
        ]);
    });

    it("infers labels from targets of a router", () => {
        const pricing = dag("pricing");

        const route = branch("route", {
            branches: ["us", "eu"] as const,
            choose: () => "us",
        });

        const us = task("us", { run: () => 1 });
        const eu = task("eu", { run: () => 2 });

        expect(pricing.parse`${route} >> ${[us, eu]}`).toBe(pricing);

        expect(pricing.spec().edges).toStrictEqual([
            { from: "route", to: "us", label: "us" },
            { from: "route", to: "eu", label: "eu" },
        ]);
    });

    it("reverses direction for <<", () => {
        const etl = dag("etl");
        const first = task("first", { run: () => 1 });
        const second = task("second", { run: () => 2 });

        expect(etl.parse`${first} << ${second}`).toBe(etl);

        expect(etl.spec().edges).toStrictEqual([
            { from: "second", to: "first" },
        ]);
    });

    it("registers a single operand without an edge", () => {
        const etl = dag("etl");

        expect(etl.parse`${task("lonely", { run: () => 1 })}`).toBe(etl);

        expect(etl.nodes().size).toBe(1);
        expect(etl.spec().edges).toStrictEqual([]);
    });

    it("allows the same definition across statements", () => {
        const etl = dag("etl");
        const a = task("a", { run: () => 1 });
        const b = task("b", { run: () => 2 });
        const c = task("c", { run: () => 3 });

        expect(etl.parse`${a} >> ${b}`).toBe(etl);
        expect(etl.parse`${b} >> ${c}`).toBe(etl);

        expect(etl.spec().edges).toStrictEqual([
            { from: "a", to: "b" },
            { from: "b", to: "c" },
        ]);
    });

    it("rejects a newline, empty set, nested list, and bad operand", () => {
        const etl = dag("etl");
        const a = task("a", { run: () => 1 });
        const b = task("b", { run: () => 2 });
        // SAFETY: deliberately invalid operands to exercise the parser guards.
        const bad = 42 as never;
        // SAFETY: a nested list is invalid and must be rejected.
        const nested = [[a]] as never;

        expect(
            () => etl.parse`${a} >> ${b}
        `
        ).toThrow(/multiple lines/u);
        expect(() => etl.parse`${[]} >> ${a}`).toThrow(/empty task list/u);
        expect(() => etl.parse`${nested}`).toThrow(/nest/u);
        expect(() => etl.parse`${bad}`).toThrow(/expects tasks/u);
    });

    it("rejects leading text and a bad operator", () => {
        const etl = dag("etl");
        const a = task("a", { run: () => 1 });
        const b = task("b", { run: () => 2 });

        expect(() => etl.parse`oops ${a}`).toThrow(/before the first/u);
        expect(() => etl.parse`${a} -> ${b}`).toThrow(/Unrecognized/u);
    });
});
