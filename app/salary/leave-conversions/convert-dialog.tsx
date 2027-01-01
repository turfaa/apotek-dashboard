"use client"

import { Loader2 } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { createLeaveConversions } from "@/lib/api/leave-conversions"
import { monthLabel } from "@/lib/ed-sales"
import { SelectedRow, selectionTotals } from "@/lib/leave-conversions"
import { rupiah } from "@/lib/rupiah"

export interface ConvertDialogProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    month: string
    selected: SelectedRow[]
    names: ReadonlyMap<number, string>
    showType: boolean
    onConverted: () => Promise<void>
    onRefused: (error: unknown) => Promise<void>
}

// The last look before the balances go down: everyone is saved, or nobody.
export function ConvertDialog({
    open,
    onOpenChange,
    month,
    selected,
    names,
    showType,
    onConverted,
    onRefused,
}: ConvertDialogProps): React.ReactElement {
    const [busy, setBusy] = useState(false)
    const totals = selectionTotals(selected)

    const convert = async () => {
        const items = selected.flatMap(({ row, days }) =>
            days === null
                ? []
                : [{ employeeID: row.candidate.employeeID, attendanceTypeID: row.candidate.attendanceType.id, days }],
        )

        setBusy(true)
        try {
            await createLeaveConversions(month, items)
        } catch (error) {
            await onRefused(error)
            setBusy(false)
            onOpenChange(false)
            return
        }

        toast.success(`${totals.days} hari cuti diuangkan`, { description: `Masuk ke gaji ${monthLabel(month)}.` })
        setBusy(false)
        onOpenChange(false)
        await onConverted()
    }

    return (
        <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
            <DialogContent className="max-h-[90dvh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>Uangkan cuti {selected.length} karyawan?</DialogTitle>
                    <DialogDescription>
                        Sisa cuti langsung berkurang, dan pembayarannya masuk ke gaji <strong>{monthLabel(month)}</strong>.
                    </DialogDescription>
                </DialogHeader>
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Karyawan</TableHead>
                            <TableHead className="text-right">Hari</TableHead>
                            <TableHead className="text-right">Sisa nanti</TableHead>
                            <TableHead className="text-right">Total</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {selected.map(({ row, days, remainingAfter, total }) => (
                            <TableRow key={row.key}>
                                <TableCell className="font-medium">
                                    {names.get(row.candidate.employeeID) ?? "Karyawan tidak ditemukan"}
                                    {showType && (
                                        <span className="block text-xs font-normal text-muted-foreground">
                                            {row.candidate.attendanceType.name}
                                        </span>
                                    )}
                                </TableCell>
                                <TableCell className="text-right">{days}</TableCell>
                                <TableCell className="whitespace-nowrap text-right">{remainingAfter} hari</TableCell>
                                <TableCell className="whitespace-nowrap text-right">{rupiah.format(total)}</TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
                <div className="flex justify-between font-semibold">
                    <span>{totals.days} hari</span>
                    <span>{rupiah.format(totals.total)}</span>
                </div>
                <DialogFooter className="gap-2">
                    <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
                        Batal
                    </Button>
                    <Button onClick={() => void convert()} disabled={busy || !totals.valid}>
                        {busy && <Loader2 className="animate-spin" aria-hidden />}
                        Uangkan {totals.days} hari
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
