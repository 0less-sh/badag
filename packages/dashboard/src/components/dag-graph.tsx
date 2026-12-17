import type { DagDetail } from "@badag/runtime/contract";
import {
    Background,
    BackgroundVariant,
    Controls,
    Handle,
    Position,
    ReactFlow,
} from "@xyflow/react";
import type { Edge, Node, NodeProps, NodeTypes } from "@xyflow/react";
import { useMemo } from "react";

import { layoutGraph } from "../graph.ts";

interface DagNodeData extends Record<string, unknown> {
    readonly keyLabel: string;
    readonly typeLabel: string;
}

type DagNode = Node<DagNodeData, "dag">;

function DagNodeView({ data }: NodeProps<DagNode>) {
    return (
        <div className="max-w-52 min-w-36 rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-left shadow-[0_1px_2px_rgba(15,23,42,0.06)] dark:border-slate-700 dark:bg-slate-900">
            <Handle
                className="!size-2 !border !border-slate-300 !bg-slate-400 dark:!border-slate-700 dark:!bg-slate-500"
                position={Position.Left}
                type="target"
            />
            <p className="truncate font-mono text-[11px] font-semibold text-slate-900 dark:text-slate-100">
                {data.keyLabel}
            </p>
            <p className="mt-1 truncate text-[9px] font-medium tracking-[0.12em] text-slate-500 uppercase dark:text-slate-400">
                {data.typeLabel}
            </p>
            <Handle
                className="!size-2 !border !border-slate-300 !bg-slate-400 dark:!border-slate-700 dark:!bg-slate-500"
                position={Position.Right}
                type="source"
            />
        </div>
    );
}

const nodeTypes = { dag: DagNodeView } satisfies NodeTypes;

export function DagGraph({ spec }: { readonly spec: DagDetail["spec"] }) {
    const flow = useMemo(() => {
        const layout = layoutGraph(spec);

        const nodes: DagNode[] = layout.nodes.map((node) => ({
            data: { keyLabel: node.key, typeLabel: node.type },
            id: node.key,
            position: { x: node.x, y: node.y },
            type: "dag",
        }));

        const edges: Edge[] = layout.edges.map((edge) => ({
            id: `${edge.from}->${edge.to}:${edge.label ?? ""}`,
            label: edge.label,
            labelStyle: {
                fontFamily:
                    "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
                fontSize: 10,
            },
            source: edge.from,
            target: edge.to,
            type: "smoothstep",
        }));

        return { edges, nodes };
    }, [spec]);

    if (spec.nodes.length === 0) {
        return (
            <p className="px-6 py-12 text-center text-[13px] text-slate-500 dark:text-slate-400">
                No nodes in this graph.
            </p>
        );
    }

    return (
        <div className="h-[430px] min-h-80 w-full bg-slate-50/60 dark:bg-slate-950/40">
            <ReactFlow
                className="badag-flow"
                edges={flow.edges}
                elementsSelectable={false}
                fitView
                fitViewOptions={{ padding: 0.18 }}
                minZoom={0.3}
                nodeTypes={nodeTypes}
                nodes={flow.nodes}
                nodesConnectable={false}
                nodesDraggable={false}
                proOptions={{ hideAttribution: true }}
            >
                <Background
                    gap={24}
                    size={1}
                    variant={BackgroundVariant.Dots}
                />
                <Controls showInteractive={false} />
            </ReactFlow>
        </div>
    );
}
