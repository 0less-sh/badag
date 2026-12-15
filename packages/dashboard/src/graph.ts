export interface GraphInputNode {
    readonly key: string;
    readonly type: string;
}

export interface GraphInputEdge {
    readonly from: string;
    readonly label?: string;
    readonly to: string;
}

export interface GraphInput {
    readonly edges: readonly GraphInputEdge[];
    readonly nodes: readonly GraphInputNode[];
}

export interface GraphLayoutNode {
    readonly key: string;
    readonly type: string;
    readonly x: number;
    readonly y: number;
}

export interface GraphLayoutEdge {
    readonly from: string;
    label?: string;
    readonly to: string;
}

export interface GraphLayout {
    readonly edges: readonly GraphLayoutEdge[];
    readonly height: number;
    readonly nodes: readonly GraphLayoutNode[];
    readonly width: number;
}

const NODE_WIDTH = 200;
const NODE_HEIGHT = 64;
const COLUMN_GAP = 80;
const ROW_GAP = 28;
const PADDING = 24;

const buildAdjacency = (spec: GraphInput) => {
    const outgoing = new Map<string, string[]>();
    const incoming = new Map<string, number>();

    for (const node of spec.nodes) {
        outgoing.set(node.key, []);
        incoming.set(node.key, 0);
    }

    for (const edge of spec.edges) {
        const targets = outgoing.get(edge.from);

        if (targets === undefined || !incoming.has(edge.to)) {
            continue;
        }

        targets.push(edge.to);
        incoming.set(edge.to, (incoming.get(edge.to) ?? 0) + 1);
    }

    return { incoming, outgoing };
};

const assignLevels = (
    nodes: readonly GraphInputNode[],
    outgoing: ReadonlyMap<string, string[]>,
    incoming: ReadonlyMap<string, number>
): Map<string, number> => {
    const levels = new Map(nodes.map((node) => [node.key, 0]));
    const pending = new Map(incoming);

    const queue: string[] = [];

    for (const node of nodes) {
        if ((pending.get(node.key) ?? 0) === 0) {
            queue.push(node.key);
        }
    }

    let cursor = 0;

    while (cursor < queue.length) {
        const current = queue[cursor];

        cursor += 1;

        if (current === undefined) {
            continue;
        }

        for (const next of outgoing.get(current) ?? []) {
            const nextLevel = Math.max(
                levels.get(next) ?? 0,
                (levels.get(current) ?? 0) + 1
            );

            levels.set(next, nextLevel);

            const remaining = (pending.get(next) ?? 0) - 1;

            pending.set(next, remaining);

            if (remaining === 0) {
                queue.push(next);
            }
        }
    }

    return levels;
};

const groupColumns = (
    nodes: readonly GraphInputNode[],
    levels: ReadonlyMap<string, number>
): Map<number, GraphInputNode[]> => {
    const columns = new Map<number, GraphInputNode[]>();

    for (const node of nodes) {
        const level = levels.get(node.key) ?? 0;
        const column = columns.get(level);

        if (column === undefined) {
            columns.set(level, [node]);
        } else {
            column.push(node);
        }
    }

    return columns;
};

const positionColumns = (columns: ReadonlyMap<number, GraphInputNode[]>) => {
    const columnCount =
        columns.size === 0 ? 1 : Math.max(...columns.keys()) + 1;

    const maxRows = Math.max(
        ...[...columns.values()].map((column) => column.length),
        0
    );

    const width =
        PADDING * 2 +
        columnCount * NODE_WIDTH +
        Math.max(0, columnCount - 1) * COLUMN_GAP;

    const height =
        PADDING * 2 +
        maxRows * NODE_HEIGHT +
        Math.max(0, maxRows - 1) * ROW_GAP;

    const positioned = new Map<string, GraphLayoutNode>();

    for (const [level, column] of columns) {
        const columnHeight =
            column.length * NODE_HEIGHT +
            Math.max(0, column.length - 1) * ROW_GAP;

        const offsetY = PADDING + (height - PADDING * 2 - columnHeight) / 2;

        for (const [row, node] of column.entries()) {
            positioned.set(node.key, {
                key: node.key,
                type: node.type,
                x: PADDING + level * (NODE_WIDTH + COLUMN_GAP),
                y: offsetY + row * (NODE_HEIGHT + ROW_GAP),
            });
        }
    }

    return { height, positioned, width };
};

const buildEdges = (
    edges: readonly GraphInputEdge[],
    positioned: ReadonlyMap<string, GraphLayoutNode>
): GraphLayoutEdge[] => {
    const result: GraphLayoutEdge[] = [];

    for (const edge of edges) {
        if (!positioned.has(edge.from) || !positioned.has(edge.to)) {
            continue;
        }

        const nextEdge: GraphLayoutEdge = {
            from: edge.from,
            to: edge.to,
        };

        if (edge.label !== undefined) {
            nextEdge.label = edge.label;
        }

        result.push(nextEdge);
    }

    return result;
};

/**
 * Arrange a graph into left-to-right dependency columns for React Flow.
 *
 * Nodes with no incoming edge sit in the first column; each other node sits one
 * column after its deepest dependency. Columns are vertically centered.
 */
export const layoutGraph = (spec: GraphInput): GraphLayout => {
    if (spec.nodes.length === 0) {
        return { edges: [], height: 0, nodes: [], width: 0 };
    }

    const { incoming, outgoing } = buildAdjacency(spec);
    const levels = assignLevels(spec.nodes, outgoing, incoming);
    const columns = groupColumns(spec.nodes, levels);
    const { height, positioned, width } = positionColumns(columns);

    return {
        edges: buildEdges(spec.edges, positioned),
        height,
        nodes: [...positioned.values()],
        width,
    };
};
