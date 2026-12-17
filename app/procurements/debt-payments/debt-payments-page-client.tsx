"use client"

import { useState } from "react"
import Link from "next/link"
import { History, Loader2, RefreshCw } from "lucide-react"
import { toast } from "sonner"
import { SupplierCount, SupplierFilter } from "@/components/supplier-filter"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import {
    Table,
    TableBody,
    TableCell,
    TableFooter,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table"
import { useDebts } from "@/lib/api/hooks"
import { Debt, DebtPaymentApiError, fromCents, previewTransfers, toCents } from "@/lib/api/debt-payment"
import { rupiah } from "@/lib/rupiah"
import { useRupiahFormat } from "@/lib/rupiah-format-context"
import { cn } from "@/lib/utils"
import { TransferDraft, mergeDrafts } from "./drafts"
import { formatDate, formatDateTime } from "./format"
import { DoneBanner, ReviewStep } from "./review-step"

// Pembayaran Hutang: pick unpaid supplier invoices (fetched live from
// Vmedis), review one transfer per supplier, and download the OCBC BI-FAST
// upload file. The selection and the edits live here, so going back to the
// list and on to the review again keeps them.
export function DebtPaymentsPageClient(): React.ReactElement {
    const { data, error, isLoading, isValidating, mutate } = useDebts()
    const [step, setStep] = useState<"select" | "review">("select")
    const [selected, setSelected] = useState<Set<number>>(new Set())
    const [drafts, setDrafts] = useState<TransferDraft[]>([])
    const [previewing, setPreviewing] = useState(false)
    const [doneFileId, setDoneFileId] = useState<number>()

    // A reload keeps the selection of invoices that are still unpaid.
    const debtIds = new Set(data?.debts.map((d) => d.vmedisId) ?? [])
    const selectedIds = [...selected].filter((id) => debtIds.has(id))

    const reload = async () => {
        setDoneFileId(undefined)
        await mutate()
    }

    const review = async () => {
        if (selectedIds.length === 0 || previewing) return

        setPreviewing(true)
        try {
            const preview = await previewTransfers(selectedIds)
            setDrafts((previous) => mergeDrafts(previous, preview.transfers))
            setDoneFileId(undefined)
            setStep("review")
            window.scrollTo({ top: 0 })
        } catch (err) {
            console.error("Failed to preview transfers:", err)
            if (err instanceof DebtPaymentApiError && err.status === 409) {
                toast.error("Sebagian faktur sudah tidak ada di Vmedis", {
                    description: "Mungkin sudah dilunasi. Daftar dimuat ulang.",
                })
                await mutate()
            } else if (err instanceof DebtPaymentApiError && err.status === 502) {
                toast.error("Vmedis tidak dapat dihubungi. Coba lagi.")
            } else {
                toast.error("Gagal menyiapkan transfer. Coba lagi.")
            }
        } finally {
            setPreviewing(false)
        }
    }

    if (step === "review" && data) {
        return (
            <ReviewStep
                drafts={drafts}
                setDrafts={setDrafts}
                remarkMaxLen={data.remarkMaxLen}
                configured={data.configured}
                debitAccountNo={data.debitAccountNo}
                onBack={() => setStep("select")}
                onInvoicesChanged={() => {
                    setStep("select")
                    void mutate()
                }}
                onDone={(fileId) => {
                    setDoneFileId(fileId)
                    setSelected(new Set())
                    setDrafts([])
                    setStep("select")
                    window.scrollTo({ top: 0 })
                    void mutate()
                }}
                onAccountSaved={() => void mutate()}
            />
        )
    }

    return (
        <div className="flex flex-col gap-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
                <p className="text-sm text-muted-foreground">
                    Pilih faktur yang akan dibayar. Data hutang diambil langsung dari Vmedis setiap kali halaman dibuka.
                </p>
                <div className="flex gap-2">
                    <Button variant="outline" asChild>
                        <Link href="/procurements/debt-payments/history">
                            <History /> Riwayat File
                        </Link>
                    </Button>
                    <Button variant="outline" onClick={reload} disabled={isValidating}>
                        <RefreshCw className={cn(isValidating && "animate-spin")} /> Muat ulang dari Vmedis
                    </Button>
                </div>
            </div>

            {doneFileId !== undefined && <DoneBanner fileId={doneFileId} />}

            {data && !data.configured && (
                <Alert variant="destructive">
                    <AlertDescription>
                        Pengaturan transfer OCBC belum diisi. Faktur bisa dilihat, tetapi file belum bisa dibuat; hubungi
                        pengelola sistem.
                    </AlertDescription>
                </Alert>
            )}

            {error && !isValidating ? (
                <Alert variant="destructive">
                    <AlertTitle>Gagal mengambil data hutang dari Vmedis</AlertTitle>
                    <AlertDescription className="flex flex-col items-start gap-3">
                        <span>
                            {error instanceof DebtPaymentApiError && error.status === 401
                                ? "Anda tidak memiliki akses. Silakan masuk kembali."
                                : "Vmedis tidak dapat dihubungi. Data lama tidak ditampilkan agar tidak salah bayar."}
                        </span>
                        <Button size="sm" variant="outline" onClick={reload}>
                            Coba lagi
                        </Button>
                    </AlertDescription>
                </Alert>
            ) : isLoading || !data ? (
                <DebtsSkeleton />
            ) : (
                <DebtsTable
                    debts={data.debts}
                    fetchedAt={data.fetchedAt}
                    selected={selected}
                    setSelected={setSelected}
                    stale={isValidating}
                />
            )}

            <SelectionBar
                debts={data?.debts ?? []}
                selectedIds={selectedIds}
                onReview={review}
                previewing={previewing}
                manualOnly={() => {
                    setDrafts((previous) => previous.filter((d) => d.manual))
                    setStep("review")
                }}
            />
        </div>
    )
}

interface DebtsTableProps {
    debts: Debt[]
    fetchedAt: string
    selected: Set<number>
    setSelected: (selected: Set<number>) => void
    stale: boolean
}

function DebtsTable({ debts, fetchedAt, selected, setSelected, stale }: DebtsTableProps): React.ReactElement {
    const { format: rupiahFormat } = useRupiahFormat()
    const [query, setQuery] = useState("")
    // The supplier's Vmedis id, as the filter's value.
    const [supplier, setSupplier] = useState<string | null>(null)

    const q = query.trim().toLowerCase()
    const matching = debts.filter(
        (d) => !q || d.invoiceNumber.toLowerCase().includes(q) || d.poNumber.toLowerCase().includes(q),
    )
    const suppliers = countDebtSuppliers(debts, matching)
    const rows = matching
        .filter((d) => supplier === null || String(d.supplier.vmedisId) === supplier)
        .sort((a, b) => (a.invoiceDate < b.invoiceDate ? -1 : a.invoiceDate > b.invoiceDate ? 1 : 0))

    const allChecked = rows.length > 0 && rows.every((d) => selected.has(d.vmedisId))
    const someChecked = rows.some((d) => selected.has(d.vmedisId))

    const toggle = (id: number, checked: boolean) => {
        const next = new Set(selected)
        if (checked) next.add(id)
        else next.delete(id)
        setSelected(next)
    }

    const toggleAll = (checked: boolean) => {
        const next = new Set(selected)
        for (const d of rows) {
            if (checked) next.add(d.vmedisId)
            else next.delete(d.vmedisId)
        }
        setSelected(next)
    }

    const sum = (pick: (d: Debt) => string | number) => fromCents(rows.reduce((s, d) => s + toCents(pick(d)), 0))
    const totals: DebtTotals = {
        debt: sum((d) => d.debtTotal),
        paid: fromCents(rows.reduce((s, d) => s + toCents(d.paidTotal) + toCents(d.returnTotal), 0)),
        outstanding: sum((d) => d.outstanding),
    }
    const rowSuppliers = new Set(rows.map((d) => d.supplier.vmedisId)).size

    if (debts.length === 0) {
        return (
            <div className="rounded-lg border p-10 text-center">
                <p className="font-medium">Tidak ada hutang supplier yang belum lunas.</p>
                <p className="mt-1 text-sm text-muted-foreground">
                    Diambil dari Vmedis {formatDateTime(fetchedAt)}. Transfer manual tetap bisa dibuat dari tombol di bawah.
                </p>
            </div>
        )
    }

    return (
        <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-3">
                <Input
                    aria-label="Cari faktur"
                    placeholder="Cari nomor faktur atau PO…"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    className="w-full sm:w-[240px]"
                />
                <SupplierFilter
                    suppliers={suppliers}
                    total={matching.length}
                    value={supplier}
                    onChange={setSupplier}
                />
                <span className="text-xs text-muted-foreground sm:ml-auto">
                    {stale ? "Memuat ulang dari Vmedis…" : `Diambil dari Vmedis: ${formatDateTime(fetchedAt)}`}
                </span>
            </div>

            <div className={cn("md:hidden print:hidden", stale && "opacity-60")}>
                <DebtCards
                    rows={rows}
                    supplierCount={rowSuppliers}
                    totals={totals}
                    selected={selected}
                    allChecked={allChecked ? true : someChecked ? "indeterminate" : false}
                    toggle={toggle}
                    toggleAll={toggleAll}
                />
            </div>

            <div className={cn("hidden overflow-x-auto rounded-lg border md:block print:block", stale && "opacity-60")}>
                <Table className="min-w-[900px]">
                    <TableHeader>
                        <TableRow>
                            <TableHead className="w-10">
                                <Checkbox
                                    checked={allChecked ? true : someChecked ? "indeterminate" : false}
                                    onCheckedChange={(checked) => toggleAll(checked === true)}
                                    disabled={rows.length === 0}
                                    aria-label="Pilih semua faktur yang tampil"
                                />
                            </TableHead>
                            <TableHead>Tanggal</TableHead>
                            <TableHead>No. Faktur</TableHead>
                            <TableHead>Supplier</TableHead>
                            <TableHead className="text-right">Nilai Hutang</TableHead>
                            <TableHead className="text-right">Bayar + Retur</TableHead>
                            <TableHead className="text-right">Kekurangan</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {rows.length === 0 && (
                            <TableRow>
                                <TableCell colSpan={7} className="py-8 text-center text-muted-foreground">
                                    Tidak ada faktur yang cocok dengan filter.
                                </TableCell>
                            </TableRow>
                        )}
                        {rows.map((d) => {
                            const checked = selected.has(d.vmedisId)
                            const inputId = `debt-${d.vmedisId}`
                            return (
                                <TableRow key={d.vmedisId} data-state={checked ? "selected" : undefined}>
                                    <TableCell>
                                        <Checkbox
                                            id={inputId}
                                            checked={checked}
                                            onCheckedChange={(next) => toggle(d.vmedisId, next === true)}
                                            aria-label={`Pilih ${d.invoiceNumber}`}
                                        />
                                    </TableCell>
                                    <TableCell className="whitespace-nowrap">{formatDate(d.invoiceDate)}</TableCell>
                                    <TableCell>
                                        <label htmlFor={inputId} className="flex flex-col gap-0.5">
                                            <span className="font-medium tabular-nums">{d.invoiceNumber}</span>
                                            {d.poNumber && <span className="text-xs text-muted-foreground">PO {d.poNumber}</span>}
                                            <EarlierFileWarning debt={d} />
                                        </label>
                                    </TableCell>
                                    <TableCell>{d.supplier.name}</TableCell>
                                    <TableCell className="text-right tabular-nums whitespace-nowrap">
                                        {rupiah.format(Number(d.debtTotal), rupiahFormat)}
                                    </TableCell>
                                    <TableCell className="text-right tabular-nums whitespace-nowrap text-muted-foreground">
                                        {rupiah.format(fromCents(toCents(d.paidTotal) + toCents(d.returnTotal)), rupiahFormat)}
                                    </TableCell>
                                    <TableCell className="text-right font-semibold tabular-nums whitespace-nowrap">
                                        {rupiah.format(Number(d.outstanding), rupiahFormat)}
                                    </TableCell>
                                </TableRow>
                            )
                        })}
                    </TableBody>
                    {rows.length > 0 && (
                        <TableFooter>
                            <TableRow>
                                <TableCell />
                                <TableCell colSpan={2}>Total</TableCell>
                                <TableCell className="font-normal text-muted-foreground">
                                    {rows.length} faktur · {rowSuppliers} supplier
                                </TableCell>
                                <TableCell className="text-right tabular-nums whitespace-nowrap">
                                    {rupiah.format(totals.debt, rupiahFormat)}
                                </TableCell>
                                <TableCell className="text-right tabular-nums whitespace-nowrap">
                                    {rupiah.format(totals.paid, rupiahFormat)}
                                </TableCell>
                                <TableCell className="text-right tabular-nums whitespace-nowrap">
                                    {rupiah.format(totals.outstanding, rupiahFormat)}
                                </TableCell>
                            </TableRow>
                        </TableFooter>
                    )}
                </Table>
            </div>
            <p className="text-xs text-muted-foreground">
                Hanya faktur dengan Kekurangan &gt; 0. Faktur yang sudah masuk file sebelumnya tetap bisa dipilih, tetapi
                diberi tanda.
            </p>
        </div>
    )
}

function EarlierFileWarning({ debt }: { debt: Debt }): React.ReactElement | null {
    const earlier = debt.inEarlierFiles[debt.inEarlierFiles.length - 1]
    if (!earlier) return null
    return (
        <span className="text-xs text-orange-700 [overflow-wrap:anywhere] dark:text-orange-300">
            Sudah ada di {earlier.filename} ({formatDate(earlier.createdAt)}) · cek Vmedis
        </span>
    )
}

interface DebtTotals {
    debt: number
    paid: number
    outstanding: number
}

// Below 768 px: one card per invoice, with everything the table's row has.
// The whole card is the checkbox's label, so a tap anywhere on it selects.
function DebtCards({
    rows,
    supplierCount,
    totals,
    selected,
    allChecked,
    toggle,
    toggleAll,
}: {
    rows: Debt[]
    supplierCount: number
    totals: DebtTotals
    selected: Set<number>
    allChecked: boolean | "indeterminate"
    toggle: (id: number, checked: boolean) => void
    toggleAll: (checked: boolean) => void
}): React.ReactElement {
    const { format: rupiahFormat } = useRupiahFormat()

    if (rows.length === 0) {
        return (
            <p className="rounded-lg border px-4 py-8 text-center text-sm text-muted-foreground">
                Tidak ada faktur yang cocok dengan filter.
            </p>
        )
    }

    return (
        <div className="flex flex-col gap-2">
            <div className="rounded-lg bg-muted px-3 py-2 text-sm">
                <div className="flex items-baseline justify-between gap-3 font-semibold">
                    <span>Total Kekurangan</span>
                    <span className="tabular-nums">{rupiah.format(totals.outstanding, rupiahFormat)}</span>
                </div>
                <p className="text-muted-foreground">
                    {rows.length} faktur · {supplierCount} supplier
                </p>
                <DebtAmounts debt={totals.debt} paid={totals.paid} />
            </div>

            <label htmlFor="debt-card-all" className="flex min-h-11 items-center gap-3 px-3 text-sm font-medium">
                <Checkbox
                    id="debt-card-all"
                    checked={allChecked}
                    onCheckedChange={(checked) => toggleAll(checked === true)}
                    aria-label="Pilih semua faktur yang tampil"
                />
                Pilih semua faktur yang tampil
            </label>

            <ul className="flex flex-col gap-2">
                {rows.map((d) => {
                    const checked = selected.has(d.vmedisId)
                    const inputId = `debt-card-${d.vmedisId}`
                    return (
                        <li key={d.vmedisId}>
                            <label
                                htmlFor={inputId}
                                className={cn("flex min-h-11 gap-3 rounded-lg border p-3", checked && "border-primary bg-muted/50")}
                            >
                                <Checkbox
                                    id={inputId}
                                    className="mt-0.5"
                                    checked={checked}
                                    onCheckedChange={(next) => toggle(d.vmedisId, next === true)}
                                    aria-label={`Pilih ${d.invoiceNumber}`}
                                />
                                <div className="flex min-w-0 flex-1 flex-col gap-1 text-sm">
                                    <span className="font-medium [overflow-wrap:anywhere]">{d.supplier.name}</span>
                                    <span className="tabular-nums text-muted-foreground [overflow-wrap:anywhere]">
                                        {d.invoiceNumber} · {formatDate(d.invoiceDate)}
                                    </span>
                                    {d.poNumber && (
                                        <span className="text-xs text-muted-foreground [overflow-wrap:anywhere]">PO {d.poNumber}</span>
                                    )}
                                    <EarlierFileWarning debt={d} />
                                    <span className="mt-1 flex flex-wrap items-baseline justify-between gap-x-3">
                                        <span>Kekurangan</span>
                                        <span className="text-base font-semibold tabular-nums">
                                            {rupiah.format(Number(d.outstanding), rupiahFormat)}
                                        </span>
                                    </span>
                                    <DebtAmounts
                                        debt={Number(d.debtTotal)}
                                        paid={fromCents(toCents(d.paidTotal) + toCents(d.returnTotal))}
                                    />
                                </div>
                            </label>
                        </li>
                    )
                })}
            </ul>
        </div>
    )
}

// The smaller amounts under Kekurangan.
function DebtAmounts({ debt, paid }: { debt: number; paid: number }): React.ReactElement {
    const { format: rupiahFormat } = useRupiahFormat()
    return (
        <>
            <span className="flex flex-wrap justify-between gap-x-3 text-sm text-muted-foreground">
                <span>Nilai Hutang</span>
                <span className="tabular-nums">{rupiah.format(debt, rupiahFormat)}</span>
            </span>
            <span className="flex flex-wrap justify-between gap-x-3 text-sm text-muted-foreground">
                <span>Bayar + Retur</span>
                <span className="tabular-nums">{rupiah.format(paid, rupiahFormat)}</span>
            </span>
        </>
    )
}

function SelectionBar({
    debts,
    selectedIds,
    onReview,
    previewing,
    manualOnly,
}: {
    debts: Debt[]
    selectedIds: number[]
    onReview: () => void
    previewing: boolean
    manualOnly: () => void
}): React.ReactElement {
    const { format: rupiahFormat } = useRupiahFormat()
    const ids = new Set(selectedIds)
    const chosen = debts.filter((d) => ids.has(d.vmedisId))
    const suppliers = new Set(chosen.map((d) => d.supplier.vmedisId)).size
    const total = fromCents(chosen.reduce((s, d) => s + toCents(d.outstanding), 0))

    return (
        <div className="sticky bottom-0 z-20 -mx-4 border-t bg-background/95 px-4 py-3 backdrop-blur md:-mx-10 md:px-10">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2">
                {chosen.length > 0 ? (
                    <>
                        <p className="text-sm" aria-label="Faktur dipilih">
                            <strong className="tabular-nums">{chosen.length}</strong> faktur ·{" "}
                            <strong className="tabular-nums">{suppliers}</strong> supplier ·{" "}
                            {/* One transfer per supplier. */}
                            <strong className="tabular-nums">{suppliers}</strong> transfer
                            <span className="ml-5 text-muted-foreground">Total</span>{" "}
                            <strong className="text-base tabular-nums">{rupiah.format(total, rupiahFormat)}</strong>
                        </p>
                    </>
                ) : (
                    <div className="text-sm text-muted-foreground">Belum ada faktur dipilih.</div>
                )}
                <div className="ml-auto flex gap-2">
                    {chosen.length === 0 && (
                        <Button variant="outline" onClick={manualOnly}>
                            Transfer manual saja
                        </Button>
                    )}
                    <Button onClick={onReview} disabled={chosen.length === 0 || previewing}>
                        {previewing && <Loader2 className="animate-spin" />}
                        Lanjut: Tinjau transfer →
                    </Button>
                </div>
            </div>
        </div>
    )
}

// Every supplier with unpaid invoices, by name, with how many of its
// invoices match the search.
function countDebtSuppliers(debts: Debt[], matching: Debt[]): SupplierCount[] {
    const counts = new Map<number, SupplierCount>()
    for (const d of debts) {
        if (!counts.has(d.supplier.vmedisId)) {
            counts.set(d.supplier.vmedisId, { value: String(d.supplier.vmedisId), label: d.supplier.name, count: 0 })
        }
    }
    for (const d of matching) counts.get(d.supplier.vmedisId)!.count++
    return [...counts.values()].sort((a, b) => a.label.localeCompare(b.label, "id"))
}

function DebtsSkeleton(): React.ReactElement {
    return (
        <div className="flex flex-col gap-3" aria-busy="true" aria-label="Memuat data hutang dari Vmedis">
            <div className="flex gap-3">
                <Skeleton className="h-9 w-[240px]" />
                <Skeleton className="h-9 w-[240px]" />
                <Skeleton className="h-9 w-[200px]" />
            </div>
            <Skeleton className="h-[360px] w-full" />
        </div>
    )
}
