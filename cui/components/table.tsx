import React, { use } from "react"
import { CaretDownIcon, CaretSortIcon, CaretUpIcon } from "@radix-ui/react-icons"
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
import RowBadges from "./row-badges"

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
    /**
     * Below 768 px (and never in print) the rows become cards. The card's
     * title is this column, by default the first one that isn't a row
     * number. Its headline value is `cardValueColumn`, by default the last
     * right-aligned column. The other columns are listed under it.
     * `cards={false}` keeps the table on phones too.
     */
    cards?: boolean
    cardTitleColumn?: number
    cardValueColumn?: number
    className?: string
    /** Makes one column's header a button that sorts the rows. */
    sort?: ColumnSort
}

export interface ColumnSort {
    column: number
    /** How the rows are sorted by the column now; absent when they aren't. */
    direction?: "asc" | "desc"
    onToggle: () => void
}

export type RowAction = (id: string) => React.ReactElement

function alignClass(align?: Alignment): string | undefined {
    return align === "right" ? "text-right tabular-nums" : undefined
}

export default function Table(props: TableProps): React.ReactElement {
    const { table, cards = true, className } = props
    if ((table.header ?? []).length == 0 && table.rows.length == 0) {
        return <></>
    }
    if (!cards) return <WideTable {...props} />

    return (
        <div className={className}>
            <div className="hidden md:block print:block">
                <WideTable {...props} />
            </div>
            <div className="md:hidden print:hidden">
                <Cards {...props} />
            </div>
        </div>
    )
}

function isRowNumber(header?: string): boolean {
    return /^no\.?$/i.test((header ?? "").trim())
}

function Cards({
    table,
    rowActions,
    onRowClick,
    linkColumn,
    empty,
    cardTitleColumn,
    cardValueColumn,
}: TableProps): React.ReactElement {
    const header = table.header ?? []
    const align = table.align ?? []
    const footer = table.footer ?? []
    const width = Math.max(header.length, table.rows[0]?.columns.length ?? 0)
    const columns = Array.from({ length: width }, (_, i) => i)

    const title =
        cardTitleColumn ??
        linkColumn ??
        columns.find((i) => !isRowNumber(header[i])) ??
        0
    const value =
        cardValueColumn ??
        [...columns].reverse().find((i) => align[i] === "right" && i !== title)
    const rest = columns.filter(
        (i) => i !== title && i !== value && !isRowNumber(header[i]),
    )

    if (table.rows.length === 0) {
        return <div className="rounded-lg border">{empty}</div>
    }

    // A record's details: label and value per row, no header.
    if (header.length === 0 && width === 2) {
        return (
            <dl className="flex flex-col divide-y rounded-lg border text-sm">
                {table.rows.map((row) => (
                    <div key={row.id} className="flex flex-col gap-0.5 px-3 py-2">
                        <dt className="text-muted-foreground">
                            {row.columns[0]}
                        </dt>
                        <dd className="min-w-0 break-words">
                            {row.columns[1] || "-"}
                        </dd>
                    </div>
                ))}
            </dl>
        )
    }

    // The footer's first filled cell is its label ("Total"); the others are
    // totals, named by their column.
    const filled = (cell: React.ReactNode) =>
        cell !== "" && cell !== null && cell !== undefined
    const labelIndex = footer.findIndex(filled)
    const totals = columns.filter(
        (i) => i !== labelIndex && filled(footer[i]),
    )

    return (
        <div className="flex flex-col gap-2">
            {footer.length > 0 && (
                <div className="rounded-lg bg-muted px-3 py-2 text-sm font-medium">
                    {totals.length === 1 ? (
                        <div className="flex items-baseline justify-between gap-3">
                            <span>{footer[labelIndex]}</span>
                            <span className="tabular-nums">
                                {footer[totals[0]]}
                            </span>
                        </div>
                    ) : (
                        <>
                            <div>{footer[labelIndex]}</div>
                            <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 font-normal">
                                {totals.map((i) => (
                                    <React.Fragment key={i}>
                                        <dt className="text-muted-foreground">
                                            {header[i]}
                                        </dt>
                                        <dd className="text-right font-medium tabular-nums">
                                            {footer[i]}
                                        </dd>
                                    </React.Fragment>
                                ))}
                            </dl>
                        </>
                    )}
                </div>
            )}
            <ul className="flex flex-col gap-2">
                {table.rows.map((row) => {
                    const titleCell = row.columns[title]
                    return (
                        <li key={row.id} className="rounded-lg border p-3">
                            <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0 font-medium">
                                    {onRowClick ? (
                                        <button
                                            type="button"
                                            className="text-left text-link underline-offset-4 hover:underline"
                                            onClick={() => onRowClick(row.id)}
                                        >
                                            {titleCell}
                                        </button>
                                    ) : (
                                        titleCell
                                    )}
                                    <RowBadges
                                        badges={row.badges}
                                        className="mt-1 flex"
                                    />
                                </div>
                                {value !== undefined && (
                                    <div className="shrink-0 text-right font-semibold tabular-nums">
                                        {row.columns[value]}
                                    </div>
                                )}
                            </div>
                            {rest.length > 0 && (
                                <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                                    {rest.map((i) => (
                                        <React.Fragment key={i}>
                                            <dt className="text-muted-foreground">
                                                {header[i]}
                                            </dt>
                                            <dd className="min-w-0 break-words">
                                                {row.columns[i]}
                                            </dd>
                                        </React.Fragment>
                                    ))}
                                </dl>
                            )}
                            {rowActions && rowActions.length > 0 && (
                                <div className="mt-2 flex flex-wrap justify-end gap-2">
                                    {rowActions.map((action) => action(row.id))}
                                </div>
                            )}
                        </li>
                    )
                })}
            </ul>
        </div>
    )
}

const ariaSort = { asc: "ascending", desc: "descending" } as const

function SortButton({
    sort,
    children,
}: {
    sort: ColumnSort
    children: React.ReactNode
}): React.ReactElement {
    const Icon =
        sort.direction === "asc"
            ? CaretUpIcon
            : sort.direction === "desc"
                ? CaretDownIcon
                : CaretSortIcon

    return (
        <button
            type="button"
            className="inline-flex items-center gap-1 hover:text-foreground"
            onClick={sort.onToggle}
        >
            {children}
            <Icon aria-hidden="true" className="h-4 w-4 print:hidden" />
        </button>
    )
}

function WideTable({
    table,
    rowActions,
    onRowClick,
    linkColumn,
    empty,
    sort,
}: TableProps): React.ReactElement {
    const tableHeader = table.header ?? []
    const tableFooter = table.footer ?? []
    const align = table.align ?? []
    const hasActions = rowActions !== undefined && rowActions.length > 0

    return (
        <TableComp>
            {tableHeader.length > 0 && (
                <TableHeader>
                    <TableRow>
                        {tableHeader.map((header, index) => (
                            <TableHead
                                key={header}
                                className={alignClass(align[index])}
                                aria-sort={
                                    sort?.column === index
                                        ? sort.direction
                                            ? ariaSort[sort.direction]
                                            : "none"
                                        : undefined
                                }
                            >
                                {sort?.column === index ? (
                                    <SortButton sort={sort}>{header}</SortButton>
                                ) : (
                                    header
                                )}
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
                                    {index === (linkColumn ?? 0) && (
                                        <RowBadges
                                            badges={row.badges}
                                            className="ml-2 align-middle"
                                        />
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

export interface TablePromiseProps extends Omit<TableProps, "table"> {
    tablePromise: Promise<TableType>
}

export function TablePromise({
    tablePromise,
    ...props
}: TablePromiseProps): React.ReactElement {
    const table = use(tablePromise)
    return <Table table={table} {...props} />
}
