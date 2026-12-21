import type { WorkflowNode } from "@badag/runtime/contract";
import {
    createColumnHelper,
    flexRender,
    getCoreRowModel,
    useReactTable,
} from "@tanstack/react-table";
import { useMemo } from "react";

import { preview } from "../lib/format.ts";
import {
    TABLE_BODY_CLASS,
    TABLE_CLASS,
    TABLE_MIN_WIDTH_CLASS,
    TABLE_ROW_CLASS,
    TABLE_TD_CLASS,
    TABLE_TH_CLASS,
    TABLE_WRAPPER_CLASS,
} from "./constants.ts";
import { StatusBadge } from "./status-badge.tsx";

const columnHelper = createColumnHelper<WorkflowNode>();

const nodeColumns = [
    columnHelper.accessor("key", {
        cell: (info) => (
            <code className="font-mono text-[12px] font-medium text-slate-900 dark:text-slate-100">
                {info.getValue()}
            </code>
        ),
        header: "Node",
    }),
    columnHelper.accessor("role", {
        cell: (info) => (
            <span className="font-mono text-[11px] tracking-wide text-slate-500 uppercase dark:text-slate-400">
                {info.getValue()}
            </span>
        ),
        header: "Role",
    }),
    columnHelper.accessor("status", {
        cell: (info) => <StatusBadge status={info.getValue()} />,
        header: "Status",
    }),
    columnHelper.display({
        cell: ({ row }) => (
            <span className="font-mono text-[11px] text-slate-600 tabular-nums dark:text-slate-400">
                {row.original.attempt} / {row.original.retries + 1}
            </span>
        ),
        header: "Attempt",
        id: "attempt",
    }),
    columnHelper.accessor("output", {
        cell: (info) => {
            const text = preview(info.getValue());

            return (
                <code
                    className="block max-w-[260px] truncate font-mono text-[11px] text-slate-600 dark:text-slate-400"
                    title={text}
                >
                    {text}
                </code>
            );
        },
        header: "Output",
    }),
    columnHelper.display({
        cell: ({ row }) => {
            if (row.original.error !== null) {
                return (
                    <span className="text-[12px] text-red-700 dark:text-red-400">
                        {row.original.error}
                    </span>
                );
            }

            if (row.original.reason !== null) {
                return (
                    <span className="text-[12px] text-slate-500 dark:text-slate-400">
                        {row.original.reason}
                    </span>
                );
            }

            return (
                <span className="text-slate-400 dark:text-slate-600">—</span>
            );
        },
        header: "Error / reason",
        id: "error",
    }),
];

export function NodesTable({
    nodes,
}: {
    readonly nodes: readonly WorkflowNode[];
}) {
    const data = useMemo(
        () => nodes.toSorted((left, right) => left.position - right.position),
        [nodes]
    );

    const table = useReactTable({
        columns: nodeColumns,
        data,
        getCoreRowModel: getCoreRowModel(),
        getRowId: (row) => row.key,
    });

    return (
        <div className={TABLE_WRAPPER_CLASS}>
            <table className={`${TABLE_CLASS} ${TABLE_MIN_WIDTH_CLASS}`}>
                <thead>
                    {table.getHeaderGroups().map((headerGroup) => (
                        <tr key={headerGroup.id}>
                            {headerGroup.headers.map((header) => (
                                <th className={TABLE_TH_CLASS} key={header.id}>
                                    {header.isPlaceholder
                                        ? null
                                        : flexRender(
                                              header.column.columnDef.header,
                                              header.getContext()
                                          )}
                                </th>
                            ))}
                        </tr>
                    ))}
                </thead>
                <tbody className={TABLE_BODY_CLASS}>
                    {table.getRowModel().rows.map((row) => (
                        <tr className={TABLE_ROW_CLASS} key={row.id}>
                            {row.getVisibleCells().map((cell) => (
                                <td className={TABLE_TD_CLASS} key={cell.id}>
                                    {flexRender(
                                        cell.column.columnDef.cell,
                                        cell.getContext()
                                    )}
                                </td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
