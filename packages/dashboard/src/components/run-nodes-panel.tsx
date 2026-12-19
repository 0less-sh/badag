import type { WorkflowNode } from "@badag/runtime/contract";

import { NodesTable } from "./nodes-table.tsx";
import { EmptyState, Panel, PanelHeader } from "./ui.tsx";

export function RunNodesPanel({
    nodes,
}: {
    readonly nodes: readonly WorkflowNode[];
}) {
    return (
        <Panel>
            <PanelHeader
                meta={`${nodes.length} ${nodes.length === 1 ? "node" : "nodes"}`}
                title="Nodes"
            />
            {nodes.length === 0 ? (
                <EmptyState>No node state recorded yet.</EmptyState>
            ) : (
                <NodesTable nodes={nodes} />
            )}
        </Panel>
    );
}
