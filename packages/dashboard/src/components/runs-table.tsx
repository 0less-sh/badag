import type { DagRunRecord } from "@badag/runtime/contract";
import { Link } from "@tanstack/react-router";
import {
    createColumnHelper,
    flexRender,
    getCoreRowModel,
    getSortedRowModel,
    useReactTable,
} from "@tanstack/react-table";
import type { SortingState } from "@tanstack/react-table";
import { Button } from "@ui-sdk/react/button";
import { useMemo, useState } from "react";

import { formatDuration, formatTime } from "../lib/format.ts";
import {
    LINK_CLASS,
    RUN_LINK_CLASS,
    SORT_BUTTON_CLASS,
    TABLE_BODY_CLASS,
    TABLE_CLASS,
    TABLE_MIN_WIDTH_CLASS,
    TABLE_ROW_CLASS,
    TABLE_TD_CLASS,
    TABLE_TH_CLASS,
    TABLE_WRAPPER_CLASS,
} from "./constants.ts";
import { StatusBadge } from "./status-badge.tsx";

const columnHelper = createColumnHelper<DagRunRecord>();

const runsColumns = [
    columnHelper.accessor("id", {
        cell: (info) => (
            <Link
                className={LINK_CLASS}
                params={{ id: String(info.getValue()) }}
                to="/runs/$id"
            >
                #{info.getValue()}
            </Link>
        ),
        header: "Run",
    }),
    columnHelper.accessor("dagKey", {
        cell: (info) => (
            <Link
                className={RUN_LINK_CLASS}
                params={{ key: info.getValue() }}
                to="/dags/$key"
            >
                {info.getValue()}
            </Link>
        ),
        header: "DAG",
    }),
    columnHelper.accessor("status", {
        cell: (info) => <StatusBadge status={info.getValue()} />,
        header: "Status",
    }),
    columnHelper.accessor("triggerType", {
        cell: (info) => (
            <span className="font-mono text-[11px] tracking-wide text-slate-500 uppercase dark:text-slate-400">
                {info.getValue()}
            </span>
        ),
        header: "Trigger",
    }),
    columnHelper.accessor("startedAt", {
        cell: (info) => (
            <span className="text-[12px] whitespace-nowrap text-slate-600 tabular-nums dark:text-slate-400">
                {formatTime(info.getValue())}
            </span>
        ),
        header: "Started",
    }),
    columnHelper.display({
        cell: ({ row }) => (
            <span className="font-mono text-[11px] text-slate-600 tabular-nums dark:text-slate-400">
                {formatDuration(
                    row.original.startedAt,
                    row.original.finishedAt
                )}
            </span>
        ),
        header: "Duration",
        id: "duration",
    }),
];

export function RunsTable({
    runs,
}: {
    readonly runs: readonly DagRunRecord[];
}) {
    const [sorting, setSorting] = useState<SortingState>([]);
    const data = useMemo(() => [...runs], [runs]);

    const table = useReactTable({
        columns: runsColumns,
        data,
        getCoreRowModel: getCoreRowModel(),
        getSortedRowModel: getSortedRowModel(),
        onSortingChange: setSorting,
        state: { sorting },
    });

    return (
        <div className={TABLE_WRAPPER_CLASS}>
            <table className={`${TABLE_CLASS} ${TABLE_MIN_WIDTH_CLASS}`}>
                <thead>
                    {table.getHeaderGroups().map((headerGroup) => (
                        <tr key={headerGroup.id}>
                            {headerGroup.headers.map((header) => {
                                let sortArrow: string | null = null;
                                const sorted = header.column.getIsSorted();

                                let ariaSort:
                                    | "ascending"
                                    | "descending"
                                    | undefined;

                                if (sorted === "asc") {
                                    sortArrow = "↑";
                                    ariaSort = "ascending";
                                } else if (sorted === "desc") {
                                    sortArrow = "↓";
                                    ariaSort = "descending";
                                }

                                return (
                                    <th
                                        aria-sort={ariaSort}
                                        className={TABLE_TH_CLASS}
                                        key={header.id}
                                    >
                                        {header.isPlaceholder ? null : (
                                            <Button
                                                className={SORT_BUTTON_CLASS}
                                                disabled={
                                                    !header.column.getCanSort()
                                                }
                                                onClick={header.column.getToggleSortingHandler()}
                                            >
                                                {flexRender(
                                                    header.column.columnDef
                                                        .header,
                                                    header.getContext()
                                                )}
                                                {sortArrow === null ? null : (
                                                    <span
                                                        aria-hidden="true"
                                                        className="text-[10px] leading-none text-slate-400 dark:text-slate-500"
                                                    >
                                                        {sortArrow}
                                                    </span>
                                                )}
                                            </Button>
                                        )}
                                    </th>
                                );
                            })}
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
