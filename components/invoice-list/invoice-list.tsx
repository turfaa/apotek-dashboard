"use client"

import React, { useRef, useState } from "react"
import { useSearchParams } from "next/navigation"
import {
    parseAsInteger,
    parseAsNativeArrayOf,
    parseAsString,
    parseAsStringLiteral,
    useQueryStates,
} from "nuqs"
import useSWR from "swr"
import useSWRInfinite from "swr/infinite"
import { format } from "date-fns"
import { id as idLocale } from "date-fns/locale"
import { Cross2Icon, MagnifyingGlassIcon } from "@radix-ui/react-icons"
import { RowBadges, Stats, StatsFallback, Table } from "@/cui/components"
import { Filter, FilteredList, RecordDetail, Row } from "@/cui/types"
import { InvoiceListPath, getInvoices } from "@/lib/api/invoices"
import { usePrintMode } from "@/lib/print-mode"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"
import { FilterPopover } from "./filter-popover"
import { DetailLink, InvoiceDetail } from "./invoice-detail"
import { useIsPhone } from "./use-media-query"
import { VmedisDumpControl } from "./vmedis-dump-control"
import { DumpKind } from "@/lib/vmedis-dump"

const pageSizes = [25, 50, 100, 200]
const defaultPageSize = 50
const searchDebounceMs = 300

// The `sort` query parameter; without it the newest come first.
const totalSorts = ["total_desc", "total_asc"] as const
type TotalSort = (typeof totalSorts)[number]
const newestFirst = "newest"

// The column holding the invoice number, rendered as the row's link.
const invoiceNumberColumn = 1

export interface InvoiceListProps {
    path: InvoiceListPath
    /** The ids of the list's filters, i.e. their query parameters. */
    filterIds: string[]
    searchPlaceholder: string
    /** What failed to load, e.g. "daftar penjualan". */
    listName: string
    /** Links to related pages, shown in an invoice's detail. */
    detailLinks?: (
        record: RecordDetail,
        range: { from: string; until: string },
    ) => DetailLink[]
    /** Lets the page's dates be dumped again from Vmedis (and stopped). */
    dump?: DumpKind
    /** What a row is called, e.g. "faktur" (default) or "retur". */
    noun?: string
    /** Title a record's dialog with its own title rather than its id. */
    titleFromRecord?: boolean
    /** Lets the list be sorted by total. Its endpoint must support `sort`. */
    sortByTotal?: boolean
}

export function InvoiceList({
    path,
    filterIds,
    searchPlaceholder,
    listName,
    detailLinks,
    dump,
    noun = "faktur",
    titleFromRecord,
    sortByTotal = false,
}: InvoiceListProps): React.ReactElement {
    const searchParams = useSearchParams()
    // Captured once per mount, like the date range picker's own default.
    const [today] = useState(() => format(new Date(), "yyyy-MM-dd"))
    const from = searchParams.get("from") ?? today
    const until = searchParams.get("until") ?? from

    const [state, setState] = useQueryStates({
        q: parseAsString.withDefault(""),
        page: parseAsInteger.withDefault(1),
        pageSize: parseAsInteger.withDefault(defaultPageSize),
        invoice: parseAsString,
        sort: parseAsStringLiteral(totalSorts),
        ...Object.fromEntries(
            filterIds.map((id) => [
                id,
                parseAsNativeArrayOf(parseAsString).withDefault([]),
            ]),
        ),
    })
    const selected = (id: string): string[] =>
        (state as unknown as { [id: string]: string[] })[id] ?? []

    const isPhone = useIsPhone()
    const { isPrintMode } = usePrintMode()

    // The query shared by every page of the list.
    const baseQuery = new URLSearchParams({ from, until })
    if (state.q) baseQuery.set("q", state.q)
    if (sortByTotal && state.sort) baseQuery.set("sort", state.sort)
    for (const id of filterIds) {
        for (const value of selected(id)) baseQuery.append(id, value)
    }

    const pageQuery = (page: number, pageSize: number) => {
        const query = new URLSearchParams(baseQuery)
        query.set("page", String(page))
        query.set("pageSize", String(pageSize))
        return query
    }

    // Wide screens show one page at a time; phones load more pages below.
    const paged = useSWR(
        isPhone ? null : [path, pageQuery(state.page, state.pageSize).toString()],
        ([p, q]) => getInvoices(p, new URLSearchParams(q)),
        { keepPreviousData: true },
    )
    const infinite = useSWRInfinite(
        (index) =>
            isPhone
                ? [path, pageQuery(index + 1, defaultPageSize).toString()]
                : null,
        ([p, q]) => getInvoices(p, new URLSearchParams(q)),
        { keepPreviousData: true },
    )

    const data: FilteredList | undefined = isPhone
        ? infinite.data?.[0]
        : paged.data
    const error: Error | undefined = isPhone ? infinite.error : paged.error
    const isLoading = isPhone ? infinite.isLoading : paged.isLoading
    const isValidating = isPhone ? infinite.isValidating : paged.isValidating
    const retry = () => (isPhone ? infinite.mutate() : paged.mutate())

    const rows: Row[] = isPhone
        ? (infinite.data ?? []).flatMap((page) => page.table.rows)
        : (data?.table.rows ?? [])

    // Search: the input updates at once, the URL (and so the request) after
    // the user pauses typing.
    const [searchInput, setSearchInput] = useState(state.q)
    const searchTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
    const onSearchChange = (value: string) => {
        setSearchInput(value)
        clearTimeout(searchTimer.current)
        searchTimer.current = setTimeout(() => {
            setState({ q: value.trim() || null, page: null })
        }, searchDebounceMs)
    }

    const setFilter = (id: string, values: string[]) =>
        setState({ [id]: values.length > 0 ? values : null, page: null })

    const setSort = (sort: TotalSort | null) => setState({ sort, page: null })
    // Largest first, then smallest first, then back to newest first.
    const nextSort = {
        newest: "total_desc",
        total_desc: "total_asc",
        total_asc: null,
    } as const

    const activeFilters = filterIds.some((id) => selected(id).length > 0)
    const resetFilters = () => {
        clearTimeout(searchTimer.current)
        setSearchInput("")
        setState({
            q: null,
            page: null,
            ...Object.fromEntries(filterIds.map((id) => [id, null])),
        })
    }

    const filters: Filter[] = data?.filters ?? []
    const total = data?.pagination.total ?? 0
    const firstRow = total === 0 ? 0 : (state.page - 1) * state.pageSize + 1
    const lastRow = Math.min(state.page * state.pageSize, total)
    const lastPage = Math.max(1, Math.ceil(total / state.pageSize))

    const emptyState = (
        <div className="flex flex-col items-center gap-2 py-8 text-center text-muted-foreground">
            <span>Tidak ada {noun} untuk rentang waktu dan filter ini.</span>
            {(activeFilters || state.q) && (
                <Button variant="outline" size="sm" onClick={resetFilters}>
                    Reset filter
                </Button>
            )}
        </div>
    )

    return (
        <div className="flex flex-col gap-4">
            {error && (
                <Alert variant="destructive">
                    <AlertTitle>Gagal memuat {listName}</AlertTitle>
                    <AlertDescription className="flex flex-col items-start gap-2">
                        <span>{error.message}</span>
                        <Button variant="outline" size="sm" onClick={retry}>
                            Coba lagi
                        </Button>
                    </AlertDescription>
                </Alert>
            )}

            {data?.stale && (
                <Alert className="border-amber-500/50 bg-amber-50 text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">
                    <AlertTitle>Data mungkin belum lengkap</AlertTitle>
                    <AlertDescription>
                        Data terakhir diambil dari Vmedis{" "}
                        {formatUpdatedAt(data.lastUpdatedAt)}, jadi {noun}{" "}
                        terbaru mungkin belum muncul.
                    </AlertDescription>
                </Alert>
            )}

            {data?.coveredSince && from < data.coveredSince && (
                <Alert className="border-amber-500/50 bg-amber-50 text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">
                    <AlertTitle>Data retur belum lengkap</AlertTitle>
                    <AlertDescription>
                        Retur penjualan baru tersedia mulai{" "}
                        {formatDate(data.coveredSince)}. Retur sebelum tanggal
                        itu tidak ditampilkan dan tidak dihitung.
                    </AlertDescription>
                </Alert>
            )}

            {dump && !isPrintMode && (
                <VmedisDumpControl
                    kind={dump}
                    from={from}
                    until={until}
                    onDumped={() => void retry()}
                />
            )}

            {data ? <Stats stats={data.summary} /> : !error && <StatsFallback />}

            {!isPrintMode && (
                <section
                    aria-label="Cari dan filter"
                    className="flex flex-wrap items-center gap-2 rounded-lg bg-muted p-3"
                >
                    <label className="relative flex min-w-[240px] flex-[2_1_280px]">
                        <span className="sr-only">Cari</span>
                        <MagnifyingGlassIcon
                            aria-hidden="true"
                            className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                        />
                        <Input
                            type="search"
                            className="bg-background pl-9"
                            placeholder={searchPlaceholder}
                            value={searchInput}
                            onChange={(e) => onSearchChange(e.target.value)}
                        />
                    </label>
                    {filters.map((filter) => (
                        <FilterPopover
                            key={filter.id}
                            filter={filter}
                            selected={selected(filter.id)}
                            onChange={(values) => setFilter(filter.id, values)}
                        />
                    ))}
                    {/* Wide screens sort from the table's Total header. */}
                    {sortByTotal && isPhone && (
                        <Select
                            value={state.sort ?? newestFirst}
                            onValueChange={(value) =>
                                setSort(
                                    value === newestFirst
                                        ? null
                                        : (value as TotalSort),
                                )
                            }
                        >
                            <SelectTrigger
                                aria-label="Urutkan"
                                className="w-auto gap-2 bg-background"
                            >
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value={newestFirst}>Terbaru</SelectItem>
                                <SelectItem value="total_desc">Total terbesar</SelectItem>
                                <SelectItem value="total_asc">Total terkecil</SelectItem>
                            </SelectContent>
                        </Select>
                    )}
                    <Button
                        variant="ghost"
                        onClick={resetFilters}
                        disabled={!activeFilters && !state.q}
                    >
                        Reset
                    </Button>
                </section>
            )}

            {!isPrintMode && activeFilters && (
                <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm text-muted-foreground">
                        Filter aktif:
                    </span>
                    {filters.flatMap((filter) =>
                        selected(filter.id).map((value) => (
                            <Button
                                key={`${filter.id}:${value}`}
                                variant="outline"
                                size="sm"
                                className="h-7 rounded-full px-3 text-xs"
                                aria-label={`Hapus filter ${filter.label}: ${optionLabel(filter, value)}`}
                                onClick={() =>
                                    setFilter(
                                        filter.id,
                                        selected(filter.id).filter(
                                            (v) => v !== value,
                                        ),
                                    )
                                }
                            >
                                {filter.label}: {optionLabel(filter, value)}
                                <Cross2Icon className="ml-1.5 h-3 w-3" />
                            </Button>
                        )),
                    )}
                </div>
            )}

            <div
                className={cn(
                    "transition-opacity",
                    isValidating && !isLoading && "opacity-60",
                )}
                aria-busy={isValidating}
            >
                {!data && !error && <ListFallback />}

                {data && !isPhone && (
                    <div className="rounded-md border overflow-x-auto">
                        <Table
                            table={data.table}
                            // Phones get InvoiceCards below.
                            cards={false}
                            onRowClick={(id) => setState({ invoice: id })}
                            linkColumn={invoiceNumberColumn}
                            empty={emptyState}
                            sort={
                                sortByTotal
                                    ? {
                                        column:
                                              (data.table.header ?? []).length - 1,
                                        direction:
                                              state.sort === "total_desc"
                                                  ? "desc"
                                                  : state.sort === "total_asc"
                                                      ? "asc"
                                                      : undefined,
                                        onToggle: () =>
                                            setSort(
                                                nextSort[state.sort ?? newestFirst],
                                            ),
                                    }
                                    : undefined
                            }
                        />
                    </div>
                )}

                {data && isPhone && (
                    <InvoiceCards
                        header={data.table.header ?? []}
                        rows={rows}
                        footer={data.table.footer}
                        onOpen={(id) => setState({ invoice: id })}
                        empty={emptyState}
                    />
                )}
            </div>

            {data && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
                    <span>
                        {isPhone
                            ? `Menampilkan ${rows.length} dari ${total} ${noun}`
                            : `Menampilkan ${firstRow}–${lastRow} dari ${total} ${noun}`}
                        {" · "}
                        Data diperbarui: {formatUpdatedAt(data.lastUpdatedAt)}
                    </span>

                    {!isPrintMode && !isPhone && (
                        <div className="flex flex-wrap items-center gap-2">
                            <label className="flex items-center gap-2">
                                Baris per halaman
                                <Select
                                    value={String(state.pageSize)}
                                    onValueChange={(value) =>
                                        setState({
                                            pageSize:
                                                Number(value) === defaultPageSize
                                                    ? null
                                                    : Number(value),
                                            page: null,
                                        })
                                    }
                                >
                                    <SelectTrigger className="h-8 w-[80px] text-foreground">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {pageSizes.map((size) => (
                                            <SelectItem
                                                key={size}
                                                value={String(size)}
                                            >
                                                {size}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </label>
                            <Button
                                variant="outline"
                                size="sm"
                                disabled={state.page <= 1}
                                onClick={() =>
                                    setState({
                                        page:
                                            state.page - 1 > 1
                                                ? state.page - 1
                                                : null,
                                    })
                                }
                            >
                                Sebelumnya
                            </Button>
                            <Button
                                variant="outline"
                                size="sm"
                                disabled={state.page >= lastPage}
                                onClick={() =>
                                    setState({ page: state.page + 1 })
                                }
                            >
                                Berikutnya
                            </Button>
                        </div>
                    )}
                </div>
            )}

            {isPhone && data && rows.length < total && (
                <Button
                    variant="outline"
                    disabled={infinite.isValidating}
                    onClick={() => infinite.setSize(infinite.size + 1)}
                >
                    Muat {Math.min(defaultPageSize, total - rows.length)}{" "}
                    berikutnya
                </Button>
            )}

            <InvoiceDetail
                path={path}
                invoiceNumber={state.invoice}
                onClose={() => setState({ invoice: null })}
                links={
                    detailLinks &&
                    ((record) => detailLinks(record, { from, until }))
                }
                noun={noun}
                titleFromRecord={titleFromRecord}
            />
        </div>
    )
}

function optionLabel(filter: Filter, value: string): string {
    return filter.options.find((o) => o.value === value)?.label ?? value
}

function formatDate(date: string): string {
    return format(new Date(`${date}T00:00:00`), "d MMMM yyyy", { locale: idLocale })
}

function formatUpdatedAt(lastUpdatedAt?: string): string {
    if (!lastUpdatedAt) return "tidak diketahui"
    return format(new Date(lastUpdatedAt), "d MMM yyyy HH:mm", {
        locale: idLocale,
    })
}

/** The phone layout: one card per invoice instead of a wide table. */
function InvoiceCards({
    header,
    rows,
    footer,
    onOpen,
    empty,
}: {
    header: string[]
    rows: Row[]
    footer?: React.ReactNode[]
    onOpen: (id: string) => void
    empty: React.ReactNode
}): React.ReactElement {
    if (rows.length === 0) {
        return <div className="rounded-md border">{empty}</div>
    }

    const totalColumn = header.length - 1
    // Shown on the card's first line; the rest go below it.
    const headline = new Set([invoiceNumberColumn, totalColumn])

    return (
        <div className="flex flex-col gap-2">
            {footer && footer.length > 0 && (
                <div className="flex justify-between rounded-md bg-muted px-4 py-2 text-sm font-semibold">
                    <span>
                        {footer[0]} ({footer[invoiceNumberColumn]})
                    </span>
                    <span className="tabular-nums">{footer[totalColumn]}</span>
                </div>
            )}
            <ul className="flex flex-col gap-2">
                {rows.map((row) => (
                    <li key={row.id}>
                        <button
                            type="button"
                            onClick={() => onOpen(row.id)}
                            className="w-full rounded-md border p-3 text-left hover:bg-muted/50"
                        >
                            <div className="flex justify-between gap-3">
                                <span className="flex flex-wrap items-center gap-1.5 min-w-0">
                                    <span className="font-medium underline underline-offset-4 break-all">
                                        {row.columns[invoiceNumberColumn]}
                                    </span>
                                    <RowBadges badges={row.badges} />
                                </span>
                                <span className="font-semibold tabular-nums whitespace-nowrap">
                                    {row.columns[totalColumn]}
                                </span>
                            </div>
                            <dl className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs">
                                {row.columns.map((column, index) =>
                                    headline.has(index) ||
                                    column === "—" ? null : (
                                            <div
                                                key={index}
                                                className="flex gap-1 min-w-0 max-w-full"
                                            >
                                                <dt className="text-muted-foreground">
                                                    {header[index]}:
                                                </dt>
                                                <dd className="truncate">
                                                    {column}
                                                </dd>
                                            </div>
                                        ),
                                )}
                            </dl>
                        </button>
                    </li>
                ))}
            </ul>
        </div>
    )
}

function ListFallback(): React.ReactElement {
    return (
        <div className="rounded-md border p-4 flex flex-col gap-3">
            {Array.from({ length: 8 }).map((_, i) => (
                <Skeleton key={i} className="h-5 w-full" />
            ))}
        </div>
    )
}

export function InvoiceListFallback(): React.ReactElement {
    return (
        <div className="flex flex-col gap-4">
            <StatsFallback />
            <Skeleton className="h-14 w-full" />
            <ListFallback />
        </div>
    )
}
