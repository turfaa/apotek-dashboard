"use client"

import { Loader2, Plus, RefreshCw, Search, X } from "lucide-react"
import { useRouter } from "next/navigation"
import { use, useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import { Sheet, SheetClose, SheetContent, SheetTitle } from "@/components/ui/sheet"
import { Switch } from "@/components/ui/switch"
import {
    createEDSales,
    EDSaleApiError,
    EDSaleCandidate,
    EDSaleCandidates,
    searchEDSaleCandidates,
} from "@/lib/api/ed-sales"
import { Employee } from "@/lib/api/employee"
import { getSalesSync, SalesSyncError, syncSales } from "@/lib/api/sales-sync"
import {
    candidateKey,
    candidateSourceLabel,
    dayLabel,
    discountLabel,
    jakartaDay,
    presetRange,
    RANGE_PRESETS,
    RangePreset,
    salaryMonthFor,
    selectionTotals,
    shortMonthLabel,
    timeLabel,
    unlinkedReason,
} from "@/lib/ed-sales"
import { rupiah } from "@/lib/rupiah"
import { cn } from "@/lib/utils"

export interface AddEDSaleProps {
    employeesPromise: Promise<Employee[]>
    // YYYY-MM-DD in Jakarta.
    today: string
}

type Sync = { state: "idle" } | { state: "running" } | { state: "failed"; message: string }

type Result =
    | { state: "loading" }
    | { state: "failed"; message: string }
    | { state: "done"; data: EDSaleCandidates }

// Tambah penjualan ED (FR-3 to FR-6): search the discounted sale lines, tick
// the near-expired ones and save them; the bonus goes to their seller.
export function AddEDSale({ employeesPromise, today }: AddEDSaleProps): React.ReactElement {
    const employees = use(employeesPromise).filter((e) => e.isActive)
    const router = useRouter()

    const [open, setOpen] = useState(false)
    const [query, setQuery] = useState("")
    const [preset, setPreset] = useState<RangePreset>("7 hari terakhir")
    // Discounted lines only, unless asked: most ED sales are discounted.
    const [withoutDiscount, setWithoutDiscount] = useState(false)
    const [attempt, setAttempt] = useState(0)
    const [result, setResult] = useState<Result>({ state: "loading" })
    // Ticked lines by key, and the picked recipient of unlinked ones.
    const [ticked, setTicked] = useState<Record<string, EDSaleCandidate>>({})
    const [picked, setPicked] = useState<Record<string, number>>({})
    const [saving, setSaving] = useState(false)
    const [failure, setFailure] = useState<string | null>(null)
    const busy = useRef(false)
    const opener = useRef<HTMLButtonElement>(null)
    // Re-sync of today's sales from Vmedis, for a sale made since the last
    // scheduled dump.
    const [sync, setSync] = useState<Sync>({ state: "idle" })
    const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null)
    const syncAbort = useRef<AbortController | null>(null)

    useEffect(() => {
        if (!open) return
        const controller = new AbortController()
        // Only to show how fresh the data is: a failure shows nothing.
        getSalesSync(controller.signal)
            .then((status) => setLastSyncedAt(status.lastSyncedAt))
            .catch(() => {})
        return () => controller.abort()
    }, [open])

    useEffect(() => {
        if (!open) return
        const controller = new AbortController()
        const { from, until } = presetRange(preset, today)
        // Typing waits a moment; opening and changing the range don't.
        const wait = query.trim() === "" ? 0 : 300
        const timer = setTimeout(() => {
            setResult({ state: "loading" })
            searchEDSaleCandidates(query.trim(), from, until, withoutDiscount, controller.signal)
                .then((data) => setResult({ state: "done", data }))
                .catch((error: unknown) => {
                    if (controller.signal.aborted) return
                    console.error("Failed to search the ED sale candidates:", error)
                    setResult({
                        state: "failed",
                        message:
                            error instanceof EDSaleApiError
                                ? error.message
                                : "Data penjualan tidak dapat dimuat.",
                    })
                })
        }, wait)
        return () => {
            clearTimeout(timer)
            controller.abort()
        }
    }, [open, query, preset, withoutDiscount, today, attempt])

    const lockedMonths = result.state === "done" ? result.data.lockedMonths : []
    const rate = result.state === "done" ? result.data.rate : 0
    const selected = Object.values(ticked)
    const totals = selectionTotals(selected, rate)
    const missingRecipient = selected.filter((c) => c.recipient === null && picked[candidateKey(c)] === undefined)

    const close = () => {
        if (busy.current) return
        syncAbort.current?.abort()
        syncAbort.current = null
        setSync({ state: "idle" })
        setOpen(false)
        setQuery("")
        setPreset("7 hari terakhir")
        setWithoutDiscount(false)
        setTicked({})
        setPicked({})
        setFailure(null)
    }

    const toggle = (c: EDSaleCandidate, on: boolean) => {
        setFailure(null)
        setTicked((t) => {
            const next = { ...t }
            if (on) next[candidateKey(c)] = c
            else delete next[candidateKey(c)]
            return next
        })
    }

    const resync = async () => {
        // A click while someone else's sync runs joins it on the proxy.
        if (syncAbort.current !== null) return
        const controller = new AbortController()
        syncAbort.current = controller
        setSync({ state: "running" })
        try {
            const syncedAt = await syncSales(controller.signal)
            if (controller.signal.aborted) return
            setLastSyncedAt(syncedAt)
            setSync({ state: "idle" })
            // Search again with the fresh sales; ticked lines stay ticked.
            setAttempt((a) => a + 1)
            toast.success("Data penjualan diperbarui dari Vmedis")
        } catch (error) {
            if (controller.signal.aborted) return
            console.error("Failed to sync the sales:", error)
            setSync({
                state: "failed",
                message:
                    error instanceof SalesSyncError ? error.message : "Gagal memperbarui data penjualan. Coba lagi.",
            })
        } finally {
            if (syncAbort.current === controller) syncAbort.current = null
        }
    }

    const syncButton = (
        <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-11 shrink-0 md:h-8"
            disabled={sync.state === "running" || saving}
            onClick={() => void resync()}
        >
            {sync.state === "running" ? (
                <Loader2 className="animate-spin" aria-hidden />
            ) : (
                <RefreshCw aria-hidden />
            )}
            {sync.state === "running" ? "Memperbarui…" : "Perbarui dari Vmedis"}
        </Button>
    )

    const save = async () => {
        if (busy.current || selected.length === 0 || missingRecipient.length > 0) return
        busy.current = true
        setSaving(true)
        setFailure(null)
        try {
            const records = await createEDSales(
                selected.map((c) => ({
                    invoiceNumber: c.invoiceNumber,
                    idInSale: c.idInSale,
                    employeeId: c.recipient === null ? picked[candidateKey(c)] : undefined,
                })),
            )
            toast.success(`${records.length} penjualan ED dicatat`)
            busy.current = false
            close()
            router.refresh()
        } catch (error) {
            console.error("Failed to save the ED sales:", error)
            setFailure(
                error instanceof EDSaleApiError
                    ? error.message
                    : "Gagal menyimpan. Pilihan masih ada; coba lagi.",
            )
        } finally {
            busy.current = false
            setSaving(false)
        }
    }

    const openButton = (className: string) => (
        <Button
            className={className}
            onClick={(e) => {
                opener.current = e.currentTarget
                setOpen(true)
            }}
        >
            <Plus aria-hidden />
            Tambah penjualan ED
        </Button>
    )

    const recipientMonth = (c: EDSaleCandidate): string | null => {
        if (c.recipient !== null) return c.salaryMonth
        const employeeId = picked[candidateKey(c)]
        if (employeeId === undefined) return null
        const months = lockedMonths.find((l) => l.employeeId === employeeId)?.months ?? []
        return salaryMonthFor(c.saleMonth, months)
    }

    return (
        <>
            {openButton("hidden md:inline-flex")}
            <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-background px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 md:hidden print:hidden">
                {openButton("h-12 w-full text-base")}
            </div>

            <Sheet open={open} onOpenChange={(next) => !next && close()}>
                <SheetContent
                    hideClose
                    aria-describedby={undefined}
                    className="flex w-full flex-col gap-0 p-0 sm:max-w-none md:w-[520px]"
                    onInteractOutside={(e) => {
                        if (selected.length > 0) e.preventDefault()
                    }}
                    onCloseAutoFocus={(e) => {
                        e.preventDefault()
                        opener.current?.focus()
                    }}
                >
                    <div className="flex shrink-0 items-center justify-between py-3 pl-4 pr-2 md:pl-7 md:pr-5 md:pt-5">
                        <SheetTitle className="text-xl">Tambah penjualan ED</SheetTitle>
                        <SheetClose asChild>
                            <Button variant="ghost" size="icon" className="size-11" aria-label="Tutup">
                                <X aria-hidden />
                            </Button>
                        </SheetClose>
                    </div>

                    <div className="flex shrink-0 flex-col gap-2 px-4 pb-3 md:px-7">
                        <div className="flex gap-2">
                            <div className="relative min-w-0 flex-1">
                                <Search
                                    className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                                    aria-hidden
                                />
                                <Input
                                    type="search"
                                    aria-label="Cari no. faktur atau nama obat"
                                    placeholder="Cari no. faktur atau nama obat"
                                    autoComplete="off"
                                    className="h-12 pl-9 text-base md:h-10 md:text-sm"
                                    value={query}
                                    onChange={(e) => setQuery(e.target.value)}
                                />
                            </div>
                            <Select value={preset} onValueChange={(v) => setPreset(v as RangePreset)}>
                                <SelectTrigger aria-label="Rentang tanggal" className="h-12 w-[10.5rem] shrink-0 md:h-10">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {RANGE_PRESETS.map((p) => (
                                        <SelectItem key={p} value={p}>
                                            {p}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="flex items-center gap-2.5">
                            <Switch
                                id="ed-sale-without-discount"
                                checked={withoutDiscount}
                                onCheckedChange={setWithoutDiscount}
                            />
                            <Label htmlFor="ed-sale-without-discount" className="text-sm font-normal">
                                Tampilkan juga penjualan tanpa diskon
                            </Label>
                        </div>
                        <p className="text-xs text-muted-foreground">
                            {withoutDiscount
                                ? "Semua baris obat muncul, termasuk yang tidak diberi diskon."
                                : "Hanya baris obat yang diberi diskon yang muncul."}
                        </p>
                        <div className="flex items-center justify-between gap-3 rounded-lg bg-muted/60 px-3 py-2">
                            <p aria-live="polite" className="min-w-0 text-xs text-muted-foreground">
                                {sync.state === "running" ? (
                                    "Mengambil penjualan hari ini dari Vmedis. Biasanya kurang dari semenit…"
                                ) : sync.state === "failed" ? (
                                    <span className="text-destructive">{sync.message}</span>
                                ) : (
                                    <>
                                        Data diperbarui otomatis tiap 15 menit
                                        {lastSyncedAt !== null && ` · terakhir ${syncedLabel(lastSyncedAt, today)}`}.
                                        Penjualan barusan belum muncul? Perbarui sekarang.
                                    </>
                                )}
                            </p>
                            {syncButton}
                        </div>
                    </div>

                    <div
                        className="flex min-h-0 flex-1 flex-col overflow-y-auto border-t px-4 py-3 md:px-7"
                        aria-busy={result.state === "loading"}
                    >
                        {result.state === "loading" && (
                            <p className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
                                <Loader2 className="size-4 animate-spin" aria-hidden />
                                Mencari penjualan…
                            </p>
                        )}
                        {result.state === "failed" && (
                            <div className="flex flex-col items-start gap-2 py-6 text-sm">
                                <p className="text-destructive">{result.message}</p>
                                <Button variant="outline" onClick={() => setAttempt((a) => a + 1)}>
                                    Coba lagi
                                </Button>
                            </div>
                        )}
                        {result.state === "done" && result.data.lines.length === 0 && (
                            <div className="flex flex-col items-start gap-2 py-6 text-sm text-muted-foreground">
                                <p>
                                    Tidak ada penjualan{withoutDiscount ? "" : " berdiskon"} yang cocok di{" "}
                                    {preset.toLowerCase()}.
                                </p>
                                {preset === "7 hari terakhir" && (
                                    <Button variant="outline" onClick={() => setPreset("30 hari terakhir")}>
                                        Perluas ke 30 hari
                                    </Button>
                                )}
                            </div>
                        )}
                        {result.state === "done" && result.data.lines.length > 0 && (
                            <ul className="flex flex-col gap-2" aria-label="Penjualan">
                                {result.data.lines.map((c) => {
                                    const key = candidateKey(c)
                                    return (
                                        <CandidateRow
                                            key={key}
                                            candidate={c}
                                            ticked={ticked[key] !== undefined}
                                            onTick={(on) => toggle(c, on)}
                                            employees={employees}
                                            picked={picked[key]}
                                            onPick={(id) => {
                                                setFailure(null)
                                                setPicked((p) => ({ ...p, [key]: id }))
                                            }}
                                            salaryMonth={recipientMonth(c)}
                                            disabled={saving}
                                        />
                                    )
                                })}
                            </ul>
                        )}
                    </div>

                    <div className="flex shrink-0 flex-col gap-2 border-t px-4 pb-[max(0.875rem,env(safe-area-inset-bottom))] pt-2.5 md:px-7">
                        <p
                            role="status"
                            className={cn("min-h-5 text-sm", failure ? "text-destructive" : "text-muted-foreground")}
                        >
                            {failure ??
                                (selected.length === 0
                                    ? "Centang baris obat ED yang terjual."
                                    : `${totals.count} dipilih · Total ${rupiah.format(totals.base)} · Bonus ${rupiah.format(totals.bonus)}`)}
                        </p>
                        {missingRecipient.length > 0 && (
                            <p className="text-sm text-amber-700 dark:text-amber-400">
                                Pilih penerima bonus untuk {missingRecipient.length} baris.
                            </p>
                        )}
                        <div className="flex gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                className="h-12 px-3 md:mr-auto md:h-10 md:px-4"
                                disabled={saving}
                                onClick={close}
                            >
                                Batal
                            </Button>
                            <Button
                                type="button"
                                className="h-12 flex-1 px-3 md:h-10 md:flex-none md:px-4"
                                disabled={saving || selected.length === 0 || missingRecipient.length > 0}
                                onClick={() => void save()}
                            >
                                {saving && <Loader2 className="animate-spin" aria-hidden />}
                                Simpan
                            </Button>
                        </div>
                    </div>
                </SheetContent>
            </Sheet>
        </>
    )
}

// "14.20" today, "17 Des 14.20" on another day (Jakarta).
function syncedLabel(iso: string, today: string): string {
    const time = timeLabel(iso)
    return jakartaDay(iso) === today ? time : `${dayLabel(iso)} ${time}`
}

export function AddEDSaleFallback(): React.ReactElement {
    return (
        <Button disabled className="hidden md:inline-flex">
            <Plus aria-hidden />
            Tambah penjualan ED
        </Button>
    )
}

function CandidateRow({
    candidate: c,
    ticked,
    onTick,
    employees,
    picked,
    onPick,
    salaryMonth,
    disabled,
}: {
    candidate: EDSaleCandidate
    ticked: boolean
    onTick: (on: boolean) => void
    employees: Employee[]
    picked: number | undefined
    onPick: (id: number) => void
    salaryMonth: string | null
    disabled: boolean
}): React.ReactElement {
    const id = `ed-candidate-${c.idInSale}-${c.invoiceNumber.replace(/[^A-Za-z0-9]/g, "-")}`
    const rolled = salaryMonth !== null && salaryMonth !== c.saleMonth
    // A line recorded already, or that came back in full, can't be picked.
    const unavailable = c.alreadyRecorded || c.fullyReturned
    const partlyReturned = !c.fullyReturned && c.returnedAmount !== null && c.returnedAmount > 0

    return (
        <li
            className={cn(
                "rounded-xl border px-3 py-2.5 text-sm",
                ticked && "border-primary bg-muted/50",
                unavailable && "opacity-60",
            )}
        >
            <label htmlFor={id} className={cn("flex gap-3", !unavailable && "cursor-pointer")}>
                <Checkbox
                    id={id}
                    className="mt-0.5 size-5"
                    checked={ticked}
                    disabled={unavailable || disabled}
                    onCheckedChange={(next) => onTick(next === true)}
                />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="flex items-baseline justify-between gap-2">
                        <span className="min-w-0 font-medium [overflow-wrap:anywhere]">{c.drugName}</span>
                        <span className="shrink-0 font-semibold tabular-nums">{rupiah.format(c.base)}</span>
                    </span>
                    <span className="text-muted-foreground">
                        {c.amount} {c.unit} · {discountLabel(c.unitPrice, c.amount, c.discount)} · Bonus{" "}
                        {rupiah.format(c.bonus)}
                    </span>
                    <span className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
                        {dayLabel(c.soldAt)} {timeLabel(c.soldAt)} · {c.invoiceNumber}
                        {c.batch && ` · Batch ${c.batch}`}
                    </span>
                    {partlyReturned && (
                        <span className="text-xs font-medium text-amber-700 dark:text-amber-400">
                            Diretur {c.returnedAmount?.toLocaleString("id-ID")} {c.unit}: bonus dihitung dari sisanya
                        </span>
                    )}
                    {c.alreadyRecorded ? (
                        <span className="text-xs font-medium">Sudah dicatat</span>
                    ) : c.fullyReturned ? (
                        <span className="text-xs font-medium">Sudah diretur semua: tidak bisa dicatat</span>
                    ) : c.recipient !== null ? (
                        <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                            <span className="rounded-full bg-secondary px-2 py-0.5 font-medium">
                                {c.recipient.name}
                            </span>
                            <span className="text-muted-foreground">{candidateSourceLabel(c)}</span>
                        </span>
                    ) : (
                        <span className="mt-1 text-xs text-amber-700 dark:text-amber-400">{unlinkedReason(c)}</span>
                    )}
                    {rolled && (
                        <span className="text-xs text-muted-foreground">
                            Gaji {shortMonthLabel(c.saleMonth)} sudah di-snapshot · masuk gaji{" "}
                            {shortMonthLabel(salaryMonth)}
                        </span>
                    )}
                </span>
            </label>

            {ticked && c.recipient === null && (
                <div className="mt-2 pl-8">
                    <Select value={picked === undefined ? "" : String(picked)} onValueChange={(v) => onPick(Number(v))}>
                        <SelectTrigger aria-label={`Penerima bonus ${c.drugName}`} className="h-11 w-full md:h-9">
                            <SelectValue placeholder="Penerima bonus" />
                        </SelectTrigger>
                        <SelectContent>
                            {employees.map((e) => (
                                <SelectItem key={e.id} value={String(e.id)}>
                                    {e.name}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
            )}
        </li>
    )
}
