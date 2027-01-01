"use client"

import { Lock } from "lucide-react"
import Link from "next/link"
import { parseAsInteger, useQueryStates } from "nuqs"
import { useState } from "react"
import { EmptyState } from "@/components/empty-state"
import { ListFilters } from "@/components/list-filters"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import {
    Table,
    TableBody,
    TableCell,
    TableFooter,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table"
import { EDSale, EDSalesMonth } from "@/lib/api/ed-sales"
import { Employee } from "@/lib/api/employee"
import {
    dayLabel,
    discountLabel,
    filterRecords,
    jakartaDay,
    monthLabel,
    recordSourceLabel,
    shortMonthLabel,
    timeLabel,
} from "@/lib/ed-sales"
import { rupiah } from "@/lib/rupiah"
import { cn } from "@/lib/utils"
import { ChangeRecipientDialog, DeleteEDSaleDialog } from "./actions"

const ALL = "all"

// The record columns from 48rem of room: Tanggal, No. Faktur, Obat, Jumlah,
// Total, Penerima bonus, Dicatat, actions.
const COLUMNS =
    "@3xl:grid-cols-[4.5rem_minmax(0,1fr)_minmax(0,1.6fr)_7rem_minmax(0,1fr)_minmax(0,1.1fr)_minmax(0,1fr)_auto]"

// Daftar Penjualan on the sale's day, with its invoice open.
const invoiceHref = (r: EDSale) => {
    const day = jakartaDay(r.soldAt)
    return `/sales/invoices?${new URLSearchParams({ from: day, until: day, invoice: r.invoiceNumber })}`
}

export interface EDSalesReportProps {
    report: EDSalesMonth
    employees: Employee[]
    isAdmin: boolean
}

// Penjualan Barang ED (FR-1, FR-2, FR-9): the month's totals, the recap per
// employee and the records, by the month their bonus is paid in.
export function EDSalesReport({ report, employees, isAdmin }: EDSalesReportProps): React.ReactElement {
    const [{ employeeID }, setParams] = useQueryStates({ employeeID: parseAsInteger })
    const [query, setQuery] = useState("")

    const records = filterRecords(report.records, { query, employeeID })
    const percent = Math.round(report.rate * 100)

    return (
        <div className="flex flex-col gap-6">
            {report.returnsUnchecked && (
                <p
                    role="status"
                    className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200"
                >
                    Retur penjualan belum bisa dicek ke Vmedis saat ini. Bonus dihitung dari data retur terakhir;
                    snapshot gaji baru bisa dibuat setelah retur bisa dicek.
                </p>
            )}

            <Stats report={report} percent={percent} />

            {report.records.length === 0 ? (
                <div className="rounded-xl border">
                    <EmptyState
                        title={`Belum ada penjualan ED untuk gaji ${monthLabel(report.month)}`}
                        description="Tekan Tambah penjualan ED, lalu cari faktur atau nama obat yang dijual dengan diskon."
                    />
                </div>
            ) : (
                <>
                    <Recap report={report} percent={percent} />

                    <section aria-labelledby="ed-sales-list" className="flex flex-col gap-3">
                        <h2 id="ed-sales-list" className="text-lg font-semibold">
                            Daftar penjualan
                        </h2>
                        <ListFilters
                            className="print:hidden"
                            activeCount={employeeID === null ? 0 : 1}
                            search={
                                <Input
                                    aria-label="Cari obat atau no. faktur"
                                    placeholder="Cari obat atau no. faktur"
                                    value={query}
                                    onChange={(e) => setQuery(e.target.value)}
                                />
                            }
                        >
                            <Select
                                value={employeeID === null ? ALL : String(employeeID)}
                                onValueChange={(v) => void setParams({ employeeID: v === ALL ? null : Number(v) })}
                            >
                                <SelectTrigger aria-label="Penerima bonus" className="md:w-60">
                                    <SelectValue placeholder="Semua karyawan" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value={ALL}>Semua karyawan</SelectItem>
                                    {report.summary.map(({ employee }) => (
                                        <SelectItem key={employee.id} value={String(employee.id)}>
                                            {employee.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </ListFilters>

                        {records.length === 0 ? (
                            <EmptyState
                                title="Tidak ada penjualan yang cocok."
                                action={
                                    <Button
                                        variant="outline"
                                        onClick={() => {
                                            setQuery("")
                                            void setParams({ employeeID: null })
                                        }}
                                    >
                                        Reset filter
                                    </Button>
                                }
                            />
                        ) : (
                            <RecordList records={records} employees={employees} isAdmin={isAdmin} />
                        )}
                    </section>
                </>
            )}
        </div>
    )
}

function Stats({ report, percent }: { report: EDSalesMonth; percent: number }): React.ReactElement {
    const recipients = report.summary.length
    const snapshotted = report.summary.filter((s) => s.snapshotted).length

    let status: { label: string; note: string; tone: "open" | "partial" | "done" }
    if (recipients > 0 && snapshotted === recipients) {
        status = { label: "Sudah di-snapshot", note: "Penjualan baru masuk gaji bulan berikutnya", tone: "done" }
    } else if (snapshotted > 0) {
        status = {
            label: "Sebagian di-snapshot",
            note: `${snapshotted} dari ${recipients} karyawan sudah di-snapshot`,
            tone: "partial",
        }
    } else {
        status = { label: "Belum di-snapshot", note: "Bonus masih bisa berubah", tone: "open" }
    }

    return (
        <dl className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-3">
            <div className="bg-background px-5 py-4">
                <dt className="text-sm text-muted-foreground">Total penjualan ED</dt>
                <dd className="mt-1 text-2xl font-semibold tabular-nums">{rupiah.format(report.total.base)}</dd>
                <dd className="text-xs text-muted-foreground">
                    {report.records.length} baris obat
                    {report.records.some((r) => r.returnedAmount > 0) && " · setelah retur"}
                </dd>
            </div>
            <div className="bg-background px-5 py-4">
                <dt className="text-sm text-muted-foreground">Total bonus ({percent}%)</dt>
                <dd className="mt-1 text-2xl font-semibold tabular-nums">{rupiah.format(report.total.bonus)}</dd>
                <dd className="text-xs text-muted-foreground">{recipients} karyawan</dd>
            </div>
            <div className="bg-background px-5 py-4">
                <dt className="text-sm text-muted-foreground">Status gaji bulan ini</dt>
                <dd className="mt-2">
                    <span
                        className={cn(
                            "inline-block rounded-full px-2.5 py-0.5 text-xs font-medium",
                            status.tone === "open" && "bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
                            status.tone === "partial" && "bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
                            status.tone === "done" && "bg-muted text-foreground",
                        )}
                    >
                        {status.label}
                    </span>
                </dd>
                <dd className="mt-1.5 text-xs text-muted-foreground">{status.note}</dd>
            </div>
        </dl>
    )
}

function Recap({ report, percent }: { report: EDSalesMonth; percent: number }): React.ReactElement {
    return (
        <section aria-labelledby="ed-sales-recap" className="rounded-xl border">
            <h2 id="ed-sales-recap" className="px-4 pb-1 pt-3.5 text-lg font-semibold">
                Rekap per karyawan
            </h2>
            <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead>Karyawan</TableHead>
                        <TableHead className="text-right">Baris</TableHead>
                        <TableHead className="text-right">Penjualan</TableHead>
                        <TableHead className="text-right">Bonus ({percent}%)</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {report.summary.map((row) => (
                        <TableRow key={row.employee.id}>
                            <TableCell className="font-medium">
                                {row.employee.name}
                                {row.snapshotted && (
                                    <span className="ml-2 text-xs font-normal text-muted-foreground">gaji sudah di-snapshot</span>
                                )}
                            </TableCell>
                            <TableCell className="text-right tabular-nums">{row.lines}</TableCell>
                            <TableCell className="text-right tabular-nums">{rupiah.format(row.base)}</TableCell>
                            <TableCell className="text-right font-semibold tabular-nums">{rupiah.format(row.bonus)}</TableCell>
                        </TableRow>
                    ))}
                </TableBody>
                <TableFooter>
                    <TableRow>
                        <TableCell>Total</TableCell>
                        <TableCell className="text-right tabular-nums">{report.records.length}</TableCell>
                        <TableCell className="text-right tabular-nums">{rupiah.format(report.total.base)}</TableCell>
                        <TableCell className="text-right tabular-nums">{rupiah.format(report.total.bonus)}</TableCell>
                    </TableRow>
                </TableFooter>
            </Table>
        </section>
    )
}

// One row per record: stacked like a card on phones, in columns from 48rem
// of room (by container, so printouts get the columns too).
function RecordList({
    records,
    employees,
    isAdmin,
}: {
    records: EDSale[]
    employees: Employee[]
    isAdmin: boolean
}): React.ReactElement {
    return (
        <div className="@container rounded-xl border">
            <div
                aria-hidden
                className={cn(
                    "hidden border-b py-2 pl-4 pr-2 text-xs font-medium text-muted-foreground @3xl:grid @3xl:gap-3",
                    COLUMNS,
                )}
            >
                <span>Tanggal</span>
                <span>No. Faktur</span>
                <span>Obat</span>
                <span>Jumlah</span>
                <span className="text-right">Total</span>
                <span>Penerima bonus</span>
                <span>Dicatat</span>
                <span className="w-[4.5rem]" />
            </div>
            <ul className="divide-y" aria-label="Penjualan ED">
                {records.map((r) => (
                    <RecordRow key={r.id} record={r} employees={employees} isAdmin={isAdmin} />
                ))}
            </ul>
        </div>
    )
}

function RecordRow({
    record: r,
    employees,
    isAdmin,
}: {
    record: EDSale
    employees: Employee[]
    isAdmin: boolean
}): React.ReactElement {
    const discount = discountLabel(r.unitPrice, r.amount, r.discount)
    const rolled = r.salaryMonth !== r.saleMonth

    return (
        <li
            className={cn(
                "flex items-start gap-1 py-3 pl-3 pr-1 text-sm break-inside-avoid @3xl:grid @3xl:items-center @3xl:gap-3 @3xl:py-2.5 @3xl:pl-4 @3xl:pr-2",
                COLUMNS,
            )}
        >
            <div className="flex min-w-0 flex-1 flex-col gap-1 @3xl:contents">
                <div className="@3xl:order-3">
                    <div className="font-semibold [overflow-wrap:anywhere] @3xl:font-medium">{r.drugName}</div>
                    {r.batch && <div className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{r.batch}</div>}
                </div>
                <div className="text-muted-foreground @3xl:order-4 @3xl:text-foreground">
                    {r.amount.toLocaleString("id-ID")} {r.unit}
                    {r.returnedAmount > 0 && (
                        <span className="ml-1.5 whitespace-nowrap rounded-full bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                            Diretur {r.returnedAmount.toLocaleString("id-ID")} {r.unit}
                        </span>
                    )}
                    {r.returnedAfterSnapshot && (
                        <span
                            className="ml-1.5 whitespace-nowrap rounded-full bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground"
                            title="Barang diretur setelah gaji bulan ini di-snapshot: bonus yang sudah dibayar tidak berubah"
                        >
                            Diretur setelah gaji di-snapshot
                        </span>
                    )}
                    <span className="@3xl:hidden">
                        {" "}
                        · {discount}
                        {r.discount > 0 && ` (${rupiah.format(r.discount)})`}
                    </span>
                    <div className="hidden text-xs text-muted-foreground @3xl:block">
                        {discount}
                        {r.discount > 0 && ` · ${rupiah.format(r.discount)}`}
                    </div>
                </div>
                <div className="font-semibold tabular-nums @3xl:order-5 @3xl:text-right @3xl:font-normal">
                    {rupiah.format(r.effectiveBase)}
                    {r.effectiveBase !== r.base && (
                        <div className="text-xs font-normal text-muted-foreground">
                            <span className="sr-only">Sebelum retur </span>
                            <s>{rupiah.format(r.base)}</s>
                        </div>
                    )}
                    <div className="text-xs font-normal text-muted-foreground">bonus {rupiah.format(r.bonus)}</div>
                </div>
                <div className="@3xl:order-6">
                    <span className="font-medium">{r.employee.name}</span>{" "}
                    <span className="text-xs text-muted-foreground @3xl:block">{recordSourceLabel(r)}</span>
                </div>
                <div className="text-xs text-muted-foreground @3xl:order-1 @3xl:text-sm @3xl:text-foreground">
                    <time dateTime={r.soldAt}>
                        {dayLabel(r.soldAt)} {timeLabel(r.soldAt)}
                    </time>
                    {rolled && (
                        <span className="ml-1.5 whitespace-nowrap rounded-full bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground @3xl:ml-0 @3xl:mt-1 @3xl:inline-block">
                            Penjualan {shortMonthLabel(r.saleMonth)}
                        </span>
                    )}
                </div>
                <div className="text-xs text-muted-foreground [overflow-wrap:anywhere] @3xl:order-2 @3xl:text-sm @3xl:text-foreground">
                    {isAdmin ? (
                        <Link
                            href={invoiceHref(r)}
                            className="text-link underline-offset-2 hover:underline"
                        >
                            {r.invoiceNumber}
                        </Link>
                    ) : (
                        r.invoiceNumber
                    )}
                </div>
                <div className="text-xs text-muted-foreground [overflow-wrap:anywhere] @3xl:order-7">
                    Dicatat {r.createdByName}
                </div>
            </div>
            <div className="flex shrink-0 items-center justify-end @3xl:order-8 @3xl:w-[4.5rem] print:hidden">
                {r.locked ? (
                    <span
                        className="inline-flex size-11 items-center justify-center text-muted-foreground md:size-9"
                        title="Gaji bulan ini sudah di-snapshot: tidak bisa diubah"
                        aria-label="Terkunci: gaji sudah di-snapshot"
                        role="img"
                    >
                        <Lock className="size-4" aria-hidden />
                    </span>
                ) : (
                    <>
                        {isAdmin && <ChangeRecipientDialog record={r} employees={employees} />}
                        <DeleteEDSaleDialog record={r} />
                    </>
                )}
            </div>
        </li>
    )
}
