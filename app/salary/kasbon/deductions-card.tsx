"use client"

import Link from "next/link"
import { RupiahInput } from "@/components/rupiah-input"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { monthLabel } from "@/lib/ed-sales"
import { amountError, DebtRow } from "@/lib/employee-debts"
import { rupiah } from "@/lib/rupiah"
import { cn } from "@/lib/utils"

// What to deduct from one employee.
export interface Deduction {
    ticked: boolean
    amount: number
}

export interface DeductionsCardProps {
    month: string
    rows: DebtRow[]
    nameOf: (employeeID: number) => string
    edits: Record<number, Partial<Deduction>>
    onEdit: (employeeID: number, edit: Partial<Deduction>) => void
    disabled: boolean
    canSaveMatches: boolean
    onSaveMatches: () => void
    onAdd: (deductions: { employeeID: number; amount: number; expectedDebt: number }[]) => void
}

export function DeductionsCard({
    month,
    rows,
    nameOf,
    edits,
    onEdit,
    disabled,
    canSaveMatches,
    onSaveMatches,
    onAdd,
}: DeductionsCardProps): React.ReactElement {
    const deductionOf = (row: DebtRow): Deduction => ({
        ticked: row.selectable && (edits[row.employeeID]?.ticked ?? false),
        amount: edits[row.employeeID]?.amount ?? Math.floor(row.total),
    })

    const selectable = rows.filter((r) => r.selectable)
    const ticked = selectable.filter((r) => deductionOf(r).ticked)
    const allValid = ticked.every((r) => amountError(deductionOf(r).amount, r.total) === null)
    const toAdd = ticked.reduce((sum, r) => sum + deductionOf(r).amount, 0)
    const added = rows.reduce((sum, r) => sum + (r.deduction?.amount ?? 0), 0)

    return (
        <Card>
            <CardHeader>
                <CardTitle>2. Pilih potongan gaji {monthLabel(month)}</CardTitle>
                <CardDescription>Boleh dipotong sebagian. Sisanya muncul lagi bulan depan.</CardDescription>
            </CardHeader>
            <CardContent>
                {rows.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Belum ada karyawan yang punya utang.</p>
                ) : (
                    <Table className="min-w-[54rem]">
                        <TableHeader>
                            <TableRow>
                                <TableHead className="w-10">
                                    <Checkbox
                                        aria-label="Pilih semua"
                                        disabled={disabled || selectable.length === 0}
                                        checked={
                                            ticked.length === 0 ? false : ticked.length === selectable.length ? true : "indeterminate"
                                        }
                                        onCheckedChange={(checked) =>
                                            selectable.forEach((r) => onEdit(r.employeeID, { ticked: checked === true }))
                                        }
                                    />
                                </TableHead>
                                <TableHead>Karyawan</TableHead>
                                <TableHead className="text-right">Sisa bulan lalu</TableHead>
                                <TableHead className="text-right">Kasbon baru</TableHead>
                                <TableHead className="text-right">Sudah dibayar</TableHead>
                                <TableHead className="text-right">Total utang</TableHead>
                                <TableHead className="w-40 text-right">Dipotong</TableHead>
                                <TableHead className="text-right">Sisa nanti</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {rows.map((row) => (
                                <DeductionRow
                                    key={row.employeeID}
                                    month={month}
                                    row={row}
                                    name={nameOf(row.employeeID)}
                                    deduction={deductionOf(row)}
                                    disabled={disabled}
                                    onEdit={(edit) => onEdit(row.employeeID, edit)}
                                />
                            ))}
                        </TableBody>
                    </Table>
                )}
            </CardContent>
            <CardFooter className="flex flex-col items-stretch gap-4 md:flex-row md:items-center md:justify-between">
                <div className="text-sm">
                    {selectable.length > 0 && (
                        <>
                            <p className="font-medium">Total dipotong {rupiah.format(toAdd)}</p>
                            <p className="text-muted-foreground">Ditambahkan sebagai komponen “Utang kasbon”.</p>
                        </>
                    )}
                    {added > 0 && (
                        <>
                            <p className="font-medium">Sudah dipotong {rupiah.format(added)}</p>
                            <p className="text-muted-foreground">
                                Untuk mengubah potongan, hapus komponennya di Komponen Tambahan, lalu tambahkan lagi.
                            </p>
                        </>
                    )}
                </div>
                <div className="flex flex-col gap-2 sm:flex-row md:justify-end">
                    <Button variant="outline" onClick={onSaveMatches} disabled={disabled || !canSaveMatches}>
                        Simpan pencocokan saja
                    </Button>
                    <Button
                        disabled={disabled || ticked.length === 0 || !allValid}
                        onClick={() =>
                            onAdd(
                                ticked.map((r) => ({
                                    employeeID: r.employeeID,
                                    amount: deductionOf(r).amount,
                                    expectedDebt: r.total,
                                })),
                            )
                        }
                    >
                        Tambahkan ke gaji {ticked.length} karyawan
                    </Button>
                </div>
            </CardFooter>
        </Card>
    )
}

function DeductionRow({
    month,
    row,
    name,
    deduction,
    disabled,
    onEdit,
}: {
    month: string
    row: DebtRow
    name: string
    deduction: Deduction
    disabled: boolean
    onEdit: (edit: Partial<Deduction>) => void
}): React.ReactElement {
    const error = row.selectable ? amountError(deduction.amount, row.total) : null
    const left = row.total - (row.deduction?.amount ?? (deduction.ticked ? deduction.amount : 0))
    const noteID = `kasbon-note-${row.employeeID}`

    return (
        <TableRow>
            <TableCell>
                <Checkbox
                    aria-label={`Potong gaji ${name}`}
                    aria-describedby={noteID}
                    checked={deduction.ticked}
                    disabled={disabled || !row.selectable}
                    onCheckedChange={(checked) => onEdit({ ticked: checked === true })}
                />
            </TableCell>
            <TableCell className="max-w-72">
                <span className="font-medium">{name}</span>
                <span id={noteID} className="block text-xs text-muted-foreground">
                    <RowNote month={month} row={row} amount={deduction.amount} />
                </span>
            </TableCell>
            <Money amount={row.carriedOver} />
            <Money amount={row.newDebt} />
            <Money amount={row.paid} />
            <Money amount={row.total} className="font-medium" />
            {row.selectable ? (
                <TableCell>
                    <RupiahInput
                        aria-label={`Dipotong dari gaji ${name}`}
                        aria-invalid={error !== null}
                        aria-describedby={error ? `${noteID}-error` : undefined}
                        className={cn("px-2 text-right", error && "border-destructive")}
                        value={deduction.amount}
                        disabled={disabled}
                        // Typing an amount means it should be deducted.
                        onChange={(amount) => amount !== deduction.amount && onEdit({ amount, ticked: true })}
                    />
                    {error && (
                        <span id={`${noteID}-error`} className="mt-1 block text-xs text-destructive">
                            {error}
                        </span>
                    )}
                </TableCell>
            ) : (
                <Money amount={row.deduction?.amount ?? 0} />
            )}
            <Money amount={left} />
        </TableRow>
    )
}

function Money({ amount, className }: { amount: number; className?: string }): React.ReactElement {
    return (
        <TableCell className={cn("whitespace-nowrap text-right tabular-nums", className)}>{rupiah.format(amount)}</TableCell>
    )
}

function RowNote({ month, row, amount }: { month: string; row: DebtRow; amount: number }): React.ReactElement | null {
    const componentsHref = `/salary/additional-components?${new URLSearchParams({ employeeID: String(row.employeeID), month })}`

    switch (row.block) {
        case "added":
            return <>Sudah ditambahkan. <NoteLink href={componentsHref}>Lihat komponen</NoteLink></>
        case "snapshot":
            return (
                <>
                    Sudah ada snapshot.{" "}
                    {row.snapshotID !== null && <NoteLink href={`/salary/snapshots/${row.snapshotID}`}>Lihat snapshot</NoteLink>}
                </>
            )
        case "manual_component":
            return (
                <>
                    Sudah ada komponen kasbon manual. Hapus dulu supaya tidak terpotong dua kali.{" "}
                    <NoteLink href={componentsHref}>Lihat komponen</NoteLink>
                </>
            )
        case "overpaid":
            return <>Sudah dibayar lebih {rupiah.format(-row.total)}. Periksa jurnalnya di Vmedis.</>
    }

    if (row.selectable && amount > row.salaryTotal) {
        return (
            <span className="text-amber-700 dark:text-amber-300">
                Potongan lebih besar dari gaji bulan ini ({rupiah.format(row.salaryTotal)}). Kurangi potongannya.
            </span>
        )
    }
    return null
}

function NoteLink({ href, children }: { href: string; children: React.ReactNode }): React.ReactElement {
    return (
        <Link href={href} className="rounded-sm font-medium text-link hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            {children}
        </Link>
    )
}
