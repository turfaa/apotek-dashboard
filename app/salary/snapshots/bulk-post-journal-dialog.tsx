"use client"

import { useRef, useState } from "react"
import Link from "next/link"
import { BookCheck, CheckCircle2, Loader2, XCircle } from "lucide-react"
import { toast } from "sonner"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog"
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table"
import { useSalarySnapshotJournals } from "@/lib/api/hooks"
import {
    SalaryApiError,
    SalarySnapshot,
    SalaryJournalLine,
    SalarySnapshotJournal,
    SalarySnapshotJournalResult,
    postSalarySnapshotJournal,
} from "@/lib/api/salary"
import { rupiah } from "@/lib/rupiah"
import { useRupiahFormat } from "@/lib/rupiah-format-context"
import { JournalStatusBadge } from "./journal"

// "Posting Massal ke Jurnal": a checklist of the listed snapshots that aren't
// fully posted to the Vmedis journal, posted one after another with the same
// HRIS request as the single-snapshot dialog. A snapshot posted the first
// time posts its salary entry and the ticked utang repayments (every one that
// can be posted, by default); a partly posted one sends its failed entries
// again.

interface BulkPostJournalButtonProps {
    // The snapshots listed on the page.
    snapshots: SalarySnapshot[]
    employeeName: (snapshot: SalarySnapshot) => string
    monthName: (snapshot: SalarySnapshot) => string
    // Called after posting, e.g. to reload the snapshot list.
    onPosted?: () => void
    disabled?: boolean
}

export function BulkPostJournalButton({
    snapshots,
    employeeName,
    monthName,
    onPosted,
    disabled,
}: BulkPostJournalButtonProps): React.ReactElement {
    const [open, setOpen] = useState(false)
    const candidates = snapshots.filter((s) => s.journalStatus !== "posted")

    return (
        <>
            <Button size="sm" variant="outline" onClick={() => setOpen(true)} disabled={disabled || candidates.length === 0}>
                <BookCheck />
                Posting Massal ke Jurnal
            </Button>
            {open && (
                <BulkPostJournalDialog
                    onClose={() => setOpen(false)}
                    candidates={candidates}
                    employeeName={employeeName}
                    monthName={monthName}
                    onPosted={onPosted}
                />
            )}
        </>
    )
}

type Outcome =
    | { state: "posting" }
    | { state: "done"; journal: SalarySnapshotJournal }
    | { state: "error"; message: string }

interface Row {
    snapshot: SalarySnapshot
    journal: SalarySnapshotJournal | null
    // Why the snapshot can't be posted in bulk, when it can't.
    reason: string | null
    // The other snapshot to look at, when reason is about it.
    otherSnapshotID: number | null
    firstPost: boolean
}

function errorMessage(error: unknown): string {
    if (error instanceof SalaryApiError) return error.message
    return "Server tidak dapat dihubungi. Silakan coba lagi."
}

function buildRows(snapshots: SalarySnapshot[], results: Map<number, SalarySnapshotJournalResult> | undefined): Row[] {
    const rows: Row[] = snapshots.map((snapshot) => {
        const result = results?.get(snapshot.id)
        const journal = result?.journal ?? null
        const row: Row = { snapshot, journal, reason: null, otherSnapshotID: null, firstPost: journal?.status === "none" }

        if (result?.error) {
            row.reason = `Gagal memuat jurnal: ${errorMessage(result.error)}`
        } else if (journal?.status === "posted") {
            row.reason = "Sudah diposting."
        } else if (journal && !journal.canPost) {
            row.reason = journal.blockedReason ?? "Jurnal sedang diproses. Tunggu sebentar, lalu buka lagi dialog ini."
            row.otherSnapshotID = journal.otherPostedSnapshotID
        }
        return row
    })

    // Two snapshots of the same employee and month would post the salary
    // twice: HRIS takes the first and refuses the other, so neither is
    // posted here.
    const firstPosts = new Map<string, Row[]>()
    for (const row of rows) {
        if (!row.journal || row.reason || !row.firstPost) continue
        const key = `${row.snapshot.employeeID}-${row.snapshot.month}`
        firstPosts.set(key, [...(firstPosts.get(key) ?? []), row])
    }
    for (const group of firstPosts.values()) {
        if (group.length < 2) continue
        for (const row of group) {
            row.reason = "Ada lebih dari satu snapshot untuk karyawan dan bulan ini. Hapus yang berlebih, atau posting satu per satu."
        }
    }

    return rows
}

// The key of an utang component of a snapshot, in the unticked utang set.
function debtKey(snapshotID: number, componentIndex: number): string {
    return `${snapshotID}:${componentIndex}`
}

// The utang lines a first post of the row sends: the postable ones not
// unticked.
function tickedDebts(row: Row, uncheckedDebts: Set<string>): SalaryJournalLine[] {
    if (!row.journal || !row.firstPost) return []
    return row.journal.lines.filter(
        (line) =>
            line.kind === "debt" && line.postable && !uncheckedDebts.has(debtKey(row.snapshot.id, line.componentIndex!)),
    )
}

// The entries a post of the row sends.
function entriesToSend(row: Row, uncheckedDebts: Set<string>): number {
    const journal = row.journal!
    if (row.firstPost) {
        return 1 + tickedDebts(row, uncheckedDebts).length
    }
    return journal.lines.filter((line) => line.entry && line.entry.status !== "posted").length
}

interface BulkPostJournalDialogProps {
    onClose: () => void
    candidates: SalarySnapshot[]
    employeeName: (snapshot: SalarySnapshot) => string
    monthName: (snapshot: SalarySnapshot) => string
    onPosted?: () => void
}

function BulkPostJournalDialog({
    onClose,
    candidates,
    employeeName,
    monthName,
    onPosted,
}: BulkPostJournalDialogProps): React.ReactElement {
    const { format: rupiahFormat } = useRupiahFormat()
    // The candidates as the dialog opened: the list reloads while posting.
    const [snapshots] = useState(candidates)
    const { data: results, error, isLoading, mutate } = useSalarySnapshotJournals(snapshots.map((s) => s.id))

    // Unchecked postable snapshots. Every postable snapshot starts checked.
    const [unchecked, setUnchecked] = useState<Set<number>>(new Set())
    // Unticked utang components, by debtKey. Every postable utang starts
    // ticked.
    const [uncheckedDebts, setUncheckedDebts] = useState<Set<string>>(new Set())
    const [outcomes, setOutcomes] = useState<Map<number, Outcome>>(new Map())
    const [posting, setPosting] = useState(false)
    const [stopping, setStopping] = useState(false)
    const stopRequested = useRef(false)

    const rows = buildRows(snapshots, results)
    const posted = outcomes.size > 0
    const postable = rows.filter((row) => row.journal && !row.reason)
    const selected = postable.filter((row) => !unchecked.has(row.snapshot.id))
    const allChecked = postable.length > 0 && selected.length === postable.length
    const entryCount = selected.reduce((sum, row) => sum + entriesToSend(row, uncheckedDebts), 0)
    const salaryTotal = selected
        .filter((row) => row.firstPost)
        .reduce((sum, row) => sum + row.journal!.lines[0].amount, 0)

    const handleOpenChange = (next: boolean) => {
        if (posting || next) return
        onClose()
    }

    const toggle = (snapshotID: number, checked: boolean) => {
        const next = new Set(unchecked)
        if (checked) next.delete(snapshotID)
        else next.add(snapshotID)
        setUnchecked(next)
    }

    const toggleDebt = (snapshotID: number, componentIndex: number, checked: boolean) => {
        const next = new Set(uncheckedDebts)
        const key = debtKey(snapshotID, componentIndex)
        if (checked) next.delete(key)
        else next.add(key)
        setUncheckedDebts(next)
    }

    const toggleAll = (checked: boolean) => {
        setUnchecked(checked ? new Set() : new Set(postable.map((row) => row.snapshot.id)))
    }

    const setOutcome = (snapshotID: number, outcome: Outcome) => {
        setOutcomes((prev) => new Map(prev).set(snapshotID, outcome))
    }

    const handlePost = async () => {
        if (posting || selected.length === 0) return

        setPosting(true)
        stopRequested.current = false
        setOutcomes(new Map())

        let ok = 0
        let failed = 0
        try {
            // One at a time: each post sends its entries to Vmedis one by one.
            for (const row of selected) {
                if (stopRequested.current) break

                setOutcome(row.snapshot.id, { state: "posting" })
                try {
                    const debts = tickedDebts(row, uncheckedDebts).map((line) => line.componentIndex!)
                    const journal = await postSalarySnapshotJournal(row.snapshot.id, debts)
                    setOutcome(row.snapshot.id, { state: "done", journal })
                    if (journal.status === "posted") ok++
                    else failed++
                } catch (err) {
                    console.error(`Failed to post snapshot ${row.snapshot.id} journal:`, err)
                    setOutcome(row.snapshot.id, { state: "error", message: errorMessage(err) })
                    failed++
                }
            }
        } finally {
            setPosting(false)
            setStopping(false)
            onPosted?.()
        }

        const skipped = selected.length - ok - failed
        const summary = [
            `${ok} snapshot berhasil`,
            failed > 0 ? `${failed} gagal` : null,
            skipped > 0 ? `${skipped} dihentikan` : null,
        ].filter(Boolean).join(", ")

        if (failed === 0 && skipped === 0) {
            toast.success("Jurnal berhasil diposting", { description: summary })
        } else {
            toast.error("Posting massal belum selesai", {
                description: `${summary}. Lihat rinciannya di dialog.`,
            })
        }
    }

    const handleStop = () => {
        stopRequested.current = true
        setStopping(true)
    }

    // After posting, the dialog shows every row's outcome; a new round starts
    // from freshly loaded journals.
    const handleReload = async () => {
        setOutcomes(new Map())
        setUnchecked(new Set())
        setUncheckedDebts(new Set())
        await mutate()
    }

    return (
        <Dialog open onOpenChange={handleOpenChange}>
            <DialogContent className="sm:max-w-[960px] max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>Posting Massal ke Jurnal Keuangan Vmedis</DialogTitle>
                    <DialogDescription>
                        Snapshot yang belum diposting dibuatkan jurnal gaji dan jurnal pelunasan untuk utang yang
                        dicentang. Snapshot yang gagal sebagian hanya mengulang jurnal yang gagal.
                    </DialogDescription>
                </DialogHeader>

                {isLoading || (!results && !error) ? (
                    <p className="text-sm text-muted-foreground flex items-center gap-2 py-6">
                        <Loader2 className="h-4 w-4 animate-spin" /> Memuat jurnal {snapshots.length} snapshot...
                    </p>
                ) : error || !results ? (
                    <Alert variant="destructive">
                        <AlertDescription>Gagal memuat jurnal: {errorMessage(error)}</AlertDescription>
                    </Alert>
                ) : (
                    <div className="flex flex-col gap-4">
                        <div className="overflow-x-auto rounded-lg border">
                            <Table className="min-w-[680px]">
                                <TableHeader>
                                    <TableRow>
                                        <TableHead className="w-10">
                                            <Checkbox
                                                checked={allChecked}
                                                onCheckedChange={(checked) => toggleAll(checked === true)}
                                                disabled={posting || posted || postable.length === 0}
                                                aria-label="Pilih semua"
                                            />
                                        </TableHead>
                                        <TableHead>Karyawan</TableHead>
                                        <TableHead>Jurnal Vmedis</TableHead>
                                        <TableHead className="text-right whitespace-nowrap">Gaji</TableHead>
                                        <TableHead className="whitespace-nowrap">Pelunasan Utang</TableHead>
                                        <TableHead>{posted ? "Hasil" : "Akan dikirim"}</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {rows.map((row) => (
                                        <SnapshotRow
                                            key={row.snapshot.id}
                                            row={row}
                                            employeeName={employeeName(row.snapshot)}
                                            monthDisplay={monthName(row.snapshot)}
                                            checked={!row.reason && !!row.journal && !unchecked.has(row.snapshot.id)}
                                            onToggle={toggle}
                                            uncheckedDebts={uncheckedDebts}
                                            onToggleDebt={toggleDebt}
                                            disabled={posting || posted}
                                            outcome={outcomes.get(row.snapshot.id)}
                                            posted={posted}
                                            rupiahFormat={rupiahFormat}
                                        />
                                    ))}
                                </TableBody>
                            </Table>
                        </div>

                        {!posted && (
                            <div className="rounded-lg bg-muted px-4 py-3 text-sm flex flex-col gap-1">
                                <div>
                                    <strong>{selected.length}</strong> dari {rows.length} snapshot dipilih ·{" "}
                                    <strong>{entryCount}</strong> jurnal akan dibuat di Vmedis
                                    {salaryTotal > 0 && <> · total gaji {rupiah.format(salaryTotal, rupiahFormat)}</>}.
                                </div>
                                <div>Snapshot yang sudah diposting tidak bisa dihapus.</div>
                            </div>
                        )}
                    </div>
                )}

                <DialogFooter className="gap-2">
                    {posting ? (
                        <Button variant="outline" onClick={handleStop} disabled={stopping}>
                            {stopping ? "Menghentikan…" : "Hentikan"}
                        </Button>
                    ) : (
                        <Button variant="outline" onClick={() => handleOpenChange(false)}>
                            {posted ? "Tutup" : "Batal"}
                        </Button>
                    )}
                    {posted && !posting && (
                        <Button variant="outline" onClick={handleReload}>
                            Muat ulang
                        </Button>
                    )}
                    {results && !posted && (
                        <Button onClick={handlePost} disabled={posting || selected.length === 0}>
                            Posting {selected.length} Snapshot
                        </Button>
                    )}
                    {posting && (
                        <Button disabled>
                            <Loader2 className="animate-spin" />
                            Memposting {[...outcomes.values()].filter((o) => o.state !== "posting").length + 1} dari{" "}
                            {selected.length}…
                        </Button>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}

interface SnapshotRowProps {
    row: Row
    employeeName: string
    monthDisplay: string
    checked: boolean
    onToggle: (snapshotID: number, checked: boolean) => void
    uncheckedDebts: Set<string>
    onToggleDebt: (snapshotID: number, componentIndex: number, checked: boolean) => void
    disabled: boolean
    outcome: Outcome | undefined
    posted: boolean
    rupiahFormat: ReturnType<typeof useRupiahFormat>["format"]
}

function SnapshotRow({
    row,
    employeeName,
    monthDisplay,
    checked,
    onToggle,
    uncheckedDebts,
    onToggleDebt,
    disabled,
    outcome,
    posted,
    rupiahFormat,
}: SnapshotRowProps): React.ReactElement {
    const { snapshot, journal, reason } = row
    const inputID = `bulk-journal-${snapshot.id}`
    const debts = journal?.lines.filter((line) => line.kind === "debt") ?? []
    const ticked = tickedDebts(row, uncheckedDebts)

    return (
        <TableRow className={reason ? "text-muted-foreground" : undefined}>
            <TableCell className="align-top">
                <Checkbox
                    id={inputID}
                    checked={checked}
                    onCheckedChange={(next) => onToggle(snapshot.id, next === true)}
                    disabled={disabled || !!reason || !journal}
                    aria-label={`Pilih ${employeeName}`}
                />
            </TableCell>
            <TableCell className="align-top">
                <label htmlFor={inputID} className="block font-medium">
                    {employeeName}
                </label>
                <div className="text-xs text-muted-foreground">
                    {monthDisplay} ·{" "}
                    <Link className="underline" href={`/salary/snapshots/${snapshot.id}`}>
                        snapshot #{snapshot.id}
                    </Link>
                </div>
                {reason && (
                    <div className="text-xs text-orange-800 dark:text-orange-200 mt-1">
                        {reason}
                        {row.otherSnapshotID !== null && (
                            <>
                                {" "}
                                <Link className="underline" href={`/salary/snapshots/${row.otherSnapshotID}`}>
                                    Lihat snapshot #{row.otherSnapshotID}
                                </Link>
                            </>
                        )}
                    </div>
                )}
            </TableCell>
            <TableCell className="align-top">
                <JournalStatusBadge
                    status={outcome?.state === "done" ? outcome.journal.status : (journal?.status ?? snapshot.journalStatus)}
                />
            </TableCell>
            <TableCell className="align-top text-right whitespace-nowrap">
                {journal && row.firstPost ? rupiah.format(journal.lines[0].amount, rupiahFormat) : "—"}
            </TableCell>
            <TableCell className="align-top">
                {journal && row.firstPost && debts.length > 0 ? (
                    <ul className="flex flex-col gap-1.5 min-w-[220px]">
                        {debts.map((line) => {
                            const debtID = `${inputID}-debt-${line.componentIndex}`
                            const debtTicked = !reason && checked && ticked.includes(line)
                            return (
                                <li key={line.componentIndex} className="flex flex-col gap-0.5">
                                    <div className="flex items-center gap-2">
                                        <Checkbox
                                            id={debtID}
                                            checked={debtTicked}
                                            onCheckedChange={(next) =>
                                                onToggleDebt(snapshot.id, line.componentIndex!, next === true)
                                            }
                                            disabled={disabled || !!reason || !checked || !line.postable}
                                            aria-label={`Posting pelunasan ${line.componentDescription} ${employeeName}`}
                                        />
                                        <label
                                            htmlFor={debtID}
                                            className="flex-1 peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
                                        >
                                            {line.componentDescription}
                                        </label>
                                        <span className="whitespace-nowrap text-muted-foreground">
                                            {rupiah.format(line.amount, rupiahFormat)}
                                        </span>
                                    </div>
                                    {line.warning && (
                                        <p className="pl-6 text-xs text-orange-800 dark:text-orange-200">{line.warning}</p>
                                    )}
                                </li>
                            )
                        })}
                    </ul>
                ) : (
                    "—"
                )}
            </TableCell>
            <TableCell className="align-top">
                {posted ? (
                    <OutcomeCell outcome={outcome} />
                ) : journal && !reason ? (
                    <span className="whitespace-nowrap">
                        {row.firstPost
                            ? `${entriesToSend(row, uncheckedDebts)} jurnal`
                            : `Ulangi ${entriesToSend(row, uncheckedDebts)} jurnal gagal`}
                    </span>
                ) : (
                    "—"
                )}
            </TableCell>
        </TableRow>
    )
}

function OutcomeCell({ outcome }: { outcome: Outcome | undefined }): React.ReactElement {
    if (!outcome) {
        return <span className="text-muted-foreground">—</span>
    }

    if (outcome.state === "posting") {
        return (
            <span className="flex items-center gap-1.5 text-muted-foreground whitespace-nowrap">
                <Loader2 className="h-4 w-4 animate-spin" /> Memposting…
            </span>
        )
    }

    if (outcome.state === "error") {
        return (
            <div className="flex flex-col gap-1">
                <Badge variant="destructive" className="w-fit rounded-full font-medium shadow-none">
                    <XCircle className="h-3.5 w-3.5 mr-1" /> Gagal
                </Badge>
                <span className="text-xs text-destructive break-words">{outcome.message}</span>
            </div>
        )
    }

    const { journal } = outcome
    const recorded = journal.lines.filter((line) => line.entry !== null)
    const notPosted = recorded.filter((line) => line.entry!.status !== "posted")

    if (journal.status === "posted") {
        return (
            <Badge className="w-fit rounded-full font-medium shadow-none whitespace-nowrap">
                <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> {recorded.length} jurnal berhasil
            </Badge>
        )
    }

    return (
        <div className="flex flex-col gap-1">
            <JournalStatusBadge status={journal.status === "none" ? "none" : "partial"} />
            <span className="text-xs text-destructive break-words">
                {journal.status === "none"
                    ? "Tidak ada jurnal yang dibuat di Vmedis. "
                    : `${notPosted.length} dari ${recorded.length} jurnal belum berhasil. `}
                {notPosted.find((line) => line.entry?.error)?.entry?.error}
            </span>
        </div>
    )
}
