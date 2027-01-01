"use client"

import Link from "next/link"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { LeaveConversionApiError } from "@/lib/api/leave-conversions"
import { monthLabel } from "@/lib/ed-sales"
import { LeaveRow, rowSelection, selectedRows, selectionTotals } from "@/lib/leave-conversions"
import { usePrintMode } from "@/lib/print-mode"
import { rupiah } from "@/lib/rupiah"
import { ConvertDialog } from "./convert-dialog"

export interface ConvertCardProps {
    month: string
    rows: LeaveRow[]
    names: ReadonlyMap<number, string>
    onConverted: () => Promise<void>
    onRefused: (error: unknown) => Promise<void>
}

// Pick whose leave to convert, and how many days. Nobody is ticked at first.
export function ConvertCard({ month, rows, names, onConverted, onRefused }: ConvertCardProps): React.ReactElement {
    const { isPrintMode } = usePrintMode()
    const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set())
    const [typedDays, setTypedDays] = useState<Readonly<Record<string, string>>>({})
    const [confirming, setConfirming] = useState(false)

    const openRows = rows.filter((r) => r.state === "open")
    const selected = selectedRows(rows, ticked, typedDays)
    const totals = selectionTotals(selected)
    const allTicked = selected.length > 0 && selected.length === openRows.length
    const severalTypes = new Set(rows.map((r) => r.candidate.attendanceType.id)).size > 1

    const tick = (key: string, on: boolean) => {
        const next = new Set(ticked)
        if (on) next.add(key)
        else next.delete(key)
        setTicked(next)
    }

    // The others stay as picked. Whoever it is about must be picked again, with
    // their new balance.
    const handleRefused = async (error: unknown) => {
        await onRefused(error)
        if (!(error instanceof LeaveConversionApiError)) return
        const about = (key: string) => key.startsWith(`${error.employeeID}:`)
        setTicked(new Set([...ticked].filter((key) => !about(key))))
        setTypedDays(Object.fromEntries(Object.entries(typedDays).filter(([key]) => !about(key))))
    }

    return (
        <Card>
            <CardHeader className="px-4 sm:px-6">
                <CardTitle>Pilih karyawan</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4 px-4 sm:px-6">
                <Table className="min-w-[820px] print:min-w-0">
                    <TableHeader>
                        <TableRow>
                            {!isPrintMode && (
                                <TableHead className="w-10">
                                    <Checkbox
                                        aria-label="Pilih semua"
                                        disabled={openRows.length === 0}
                                        checked={allTicked || (selected.length > 0 && "indeterminate")}
                                        onCheckedChange={(on) =>
                                            setTicked(on === true ? new Set(openRows.map((r) => r.key)) : new Set())
                                        }
                                    />
                                </TableHead>
                            )}
                            <TableHead>Karyawan</TableHead>
                            <TableHead className="text-right">Sisa cuti sekarang</TableHead>
                            <TableHead className="text-right">Bisa diuangkan</TableHead>
                            <TableHead className="text-right">Hari diuangkan</TableHead>
                            <TableHead className="text-right">Sisa nanti</TableHead>
                            <TableHead className="text-right">Total</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {rows.map((row) => (
                            <ConvertRow
                                key={row.key}
                                row={row}
                                month={month}
                                name={names.get(row.candidate.employeeID) ?? "Karyawan tidak ditemukan"}
                                showType={severalTypes}
                                isPrintMode={isPrintMode}
                                ticked={ticked.has(row.key)}
                                typed={typedDays[row.key]}
                                onTick={(on) => tick(row.key, on)}
                                onType={(value) => {
                                    setTypedDays({ ...typedDays, [row.key]: value })
                                    tick(row.key, true)
                                }}
                            />
                        ))}
                    </TableBody>
                </Table>

                {(!isPrintMode || selected.length > 0) && (
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <p aria-live="polite">
                            {selected.length === 0 ? (
                                <span className="text-sm text-muted-foreground">Belum ada karyawan dipilih</span>
                            ) : (
                                <>
                                    <span className="font-semibold">
                                        {selected.length} karyawan, {totals.days} hari
                                    </span>{" "}
                                    · Total {rupiah.format(totals.total)}
                                </>
                            )}
                        </p>
                        {!isPrintMode && (
                            <Button onClick={() => setConfirming(true)} disabled={!totals.valid}>
                                Uangkan cuti
                            </Button>
                        )}
                    </div>
                )}
            </CardContent>

            <ConvertDialog
                open={confirming}
                onOpenChange={setConfirming}
                month={month}
                selected={selected}
                names={names}
                showType={severalTypes}
                onConverted={onConverted}
                onRefused={handleRefused}
            />
        </Card>
    )
}

interface ConvertRowProps {
    row: LeaveRow
    month: string
    name: string
    showType: boolean
    isPrintMode: boolean
    ticked: boolean
    typed: string | undefined
    onTick: (on: boolean) => void
    onType: (value: string) => void
}

function ConvertRow({
    row,
    month,
    name,
    showType,
    isPrintMode,
    ticked,
    typed,
    onTick,
    onType,
}: ConvertRowProps): React.ReactElement {
    const { attendanceType, remainingDays, creditedAfterMonth, convertibleDays, shiftFee } = row.candidate
    const open = row.state === "open"
    const { days, remainingAfter, total } = rowSelection(row, typed)
    const label = showType ? `${name}, ${attendanceType.name}` : name
    // Until it is ticked, a printed row converts nothing.
    const shown = open && (ticked || !isPrintMode)
    const errorId = `days-error-${row.key}`

    return (
        <TableRow data-state={ticked && open ? "selected" : undefined}>
            {!isPrintMode && (
                <TableCell>
                    <Checkbox
                        aria-label={open ? `Pilih ${label}` : `${label} tidak bisa dipilih`}
                        disabled={!open}
                        checked={open && ticked}
                        onCheckedChange={(on) => onTick(on === true)}
                    />
                </TableCell>
            )}
            <TableCell className="font-medium">
                {name}
                {showType && <Note>{attendanceType.name}</Note>}
                {row.state === "nothing" && <Note>Tidak ada cuti yang bisa diuangkan</Note>}
                {row.state === "converted" && <Note>{row.convertedDays} hari sudah diuangkan untuk bulan ini</Note>}
                {row.state === "snapshotted" && (
                    <Link
                        href={`/salary/snapshots/${row.candidate.snapshotID}`}
                        className="block text-xs font-normal text-link underline-offset-4 hover:underline print:no-underline"
                    >
                        Gaji {monthLabel(month)} sudah di-snapshot
                    </Link>
                )}
            </TableCell>
            <TableCell className="text-right">
                {remainingDays} hari
                {creditedAfterMonth > 0 && (
                    <Note>
                        termasuk {creditedAfterMonth} jatah setelah {monthLabel(month)}
                    </Note>
                )}
            </TableCell>
            <TableCell className="text-right">{convertibleDays} hari</TableCell>
            <TableCell className="text-right">
                {!shown ? (
                    "–"
                ) : isPrintMode ? (
                    `${days ?? 0} hari`
                ) : (
                    <>
                        <Input
                            type="text"
                            inputMode="numeric"
                            className="ml-auto w-20 text-right"
                            aria-label={`Hari diuangkan ${label}`}
                            aria-invalid={days === null}
                            aria-describedby={days === null ? errorId : undefined}
                            value={typed ?? String(convertibleDays)}
                            onChange={(e) => onType(e.target.value)}
                        />
                        {days === null && (
                            <span id={errorId} className="mt-1 block text-xs text-destructive">
                                Isi 1 sampai {convertibleDays}
                            </span>
                        )}
                    </>
                )}
            </TableCell>
            <TableCell className="text-right">{shown ? remainingAfter : remainingDays} hari</TableCell>
            <TableCell className="whitespace-nowrap text-right font-medium">
                {shown && days !== null ? (
                    <>
                        {rupiah.format(total)}
                        <Note>
                            {days} × {rupiah.format(shiftFee)}
                        </Note>
                    </>
                ) : (
                    "–"
                )}
            </TableCell>
        </TableRow>
    )
}

function Note({ children }: { children: React.ReactNode }): React.ReactElement {
    return <span className="block text-xs font-normal text-muted-foreground">{children}</span>
}
