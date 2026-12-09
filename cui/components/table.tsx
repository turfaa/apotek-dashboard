import React, { use } from "react"
import {
    Table as TableComp,
    TableBody,
    TableCell,
    TableFooter,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table"
import { cn } from "@/lib/utils"
import { Alignment, Table as TableType } from "../types"

export interface TableProps {
    table: TableType
    rowActions?: RowAction[]
    /**
     * Called with a row's id when the row is clicked. With `linkColumn`, that
     * column's cell is also a button, so the row can be opened by keyboard.
     */
    onRowClick?: (id: string) => void
    linkColumn?: number
    /** Shown in place of the rows when there are none. */
    empty?: React.ReactNode
}

export type RowAction = (id: string) => React.ReactElement

function alignClass(align?: Alignment): string | undefined {
    return align === "right" ? "text-right tabular-nums" : undefined
}

export default function Table({
    table,
    rowActions,
    onRowClick,
    linkColumn,
    empty,
}: TableProps): React.ReactElement {
    const tableHeader = table.header ?? []
    const tableFooter = table.footer ?? []
    const align = table.align ?? []
    const hasActions = rowActions !== undefined && rowActions.length > 0

    if (tableHeader.length == 0 && table.rows.length == 0) {
        return <></>
    }

    return (
        <TableComp>
            {tableHeader.length > 0 && (
                <TableHeader>
                    <TableRow>
                        {tableHeader.map((header, index) => (
                            <TableHead
                                key={header}
                                className={alignClass(align[index])}
                            >
                                {header}
                            </TableHead>
                        ))}
                    </TableRow>
                </TableHeader>
            )}

            {table.rows.length === 0 && empty !== undefined && (
                <TableBody>
                    <TableRow>
                        <TableCell
                            colSpan={
                                tableHeader.length + (hasActions ? 1 : 0) || 1
                            }
                        >
                            {empty}
                        </TableCell>
                    </TableRow>
                </TableBody>
            )}

            {table.rows.length > 0 && (
                <TableBody>
                    {table.rows.map((row) => (
                        <TableRow
                            key={row.id}
                            className={cn(onRowClick && "cursor-pointer")}
                            onClick={onRowClick && (() => onRowClick(row.id))}
                        >
                            {row.columns.map((column, index) => (
                                <TableCell
                                    key={index}
                                    className={alignClass(align[index])}
                                >
                                    {onRowClick && index === linkColumn ? (
                                        <button
                                            type="button"
                                            className="font-medium underline underline-offset-4 hover:text-muted-foreground text-left"
                                            onClick={(event) => {
                                                event.stopPropagation()
                                                onRowClick(row.id)
                                            }}
                                        >
                                            {column}
                                        </button>
                                    ) : (
                                        column
                                    )}
                                </TableCell>
                            ))}
                            {hasActions && (
                                <TableCell>
                                    {rowActions.map((action) => action(row.id))}
                                </TableCell>
                            )}
                        </TableRow>
                    ))}
                </TableBody>
            )}

            {tableFooter.length > 0 && (
                <TableFooter>
                    <TableRow>
                        {tableFooter.map((column, index) => (
                            <TableCell
                                key={index}
                                className={alignClass(align[index])}
                            >
                                {column}
                            </TableCell>
                        ))}
                        {hasActions && <TableCell />}
                    </TableRow>
                </TableFooter>
            )}
        </TableComp>
    )
}

export interface TablePromiseProps {
    tablePromise: Promise<TableType>
    rowActions?: RowAction[]
}

export function TablePromise({
    tablePromise,
    rowActions,
}: TablePromiseProps): React.ReactElement {
    const table = use(tablePromise)
    return <Table table={table} rowActions={rowActions} />
}
