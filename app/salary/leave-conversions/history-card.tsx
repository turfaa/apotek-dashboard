"use client"

import { Loader2 } from "lucide-react"
import Link from "next/link"
import { useState } from "react"
import { toast } from "sonner"
import { EmptyState } from "@/components/empty-state"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import {
    cancelLeaveConversion,
    LeaveConversion,
    LeaveConversionApiError,
    LeaveConversionCandidate,
} from "@/lib/api/leave-conversions"
import { dayLabel, jakartaDay, monthLabel, timeLabel } from "@/lib/ed-sales"
import { refusalMessage } from "@/lib/leave-conversions"
import { usePrintMode } from "@/lib/print-mode"

export interface HistoryCardProps {
    month: string
    conversions: LeaveConversion[]
    candidates: LeaveConversionCandidate[]
    names: ReadonlyMap<number, string>
    onChanged: () => Promise<void>
}

// Riwayat: the month's conversions. One can be cancelled until the month's
// salary is snapshotted.
export function HistoryCard({
    month,
    conversions,
    candidates,
    names,
    onChanged,
}: HistoryCardProps): React.ReactElement {
    const { isPrintMode } = usePrintMode()
    const types = new Map(candidates.map(({ attendanceType: t }) => [t.id, t.name]))

    return (
        <Card>
            <CardHeader className="px-4 sm:px-6">
                <CardTitle>Riwayat {monthLabel(month)}</CardTitle>
            </CardHeader>
            <CardContent className="px-4 sm:px-6">
                {conversions.length === 0 ? (
                    <EmptyState title={`Belum ada cuti yang diuangkan ke gaji ${monthLabel(month)}`} />
                ) : (
                    <Table className="min-w-[640px] print:min-w-0">
                        <TableHeader>
                            <TableRow>
                                <TableHead>Karyawan</TableHead>
                                <TableHead className="text-right">Hari</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead>Dicatat</TableHead>
                                {!isPrintMode && (
                                    <TableHead className="text-right">
                                        <span className="sr-only">Aksi</span>
                                    </TableHead>
                                )}
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {conversions.map((c) => {
                                const name = names.get(c.employeeID) ?? "Karyawan tidak ditemukan"
                                return (
                                    <TableRow key={c.id}>
                                        <TableCell className="font-medium">
                                            {name}
                                            {types.size > 1 && (
                                                <span className="block text-xs font-normal text-muted-foreground">
                                                    {types.get(c.attendanceTypeID)}
                                                </span>
                                            )}
                                        </TableCell>
                                        <TableCell className="text-right">{c.days}</TableCell>
                                        <TableCell>
                                            <Badge variant={c.snapshotID === null ? "outline" : "secondary"}>
                                                {c.snapshotID === null ? "Menunggu snapshot" : "Sudah di-snapshot"}
                                            </Badge>
                                        </TableCell>
                                        <TableCell>
                                            {c.createdByName}
                                            <span className="block text-xs text-muted-foreground">
                                                {dayLabel(c.createdAt)} {jakartaDay(c.createdAt).slice(0, 4)},{" "}
                                                {timeLabel(c.createdAt)}
                                            </span>
                                        </TableCell>
                                        {!isPrintMode && (
                                            <TableCell className="text-right">
                                                {c.snapshotID === null ? (
                                                    <CancelDialog
                                                        conversion={c}
                                                        month={month}
                                                        name={name}
                                                        names={names}
                                                        onChanged={onChanged}
                                                    />
                                                ) : (
                                                    <Link
                                                        href={`/salary/snapshots/${c.snapshotID}`}
                                                        className="text-link underline-offset-4 hover:underline"
                                                    >
                                                        Lihat snapshot
                                                    </Link>
                                                )}
                                            </TableCell>
                                        )}
                                    </TableRow>
                                )
                            })}
                        </TableBody>
                    </Table>
                )}
            </CardContent>
        </Card>
    )
}

interface CancelDialogProps {
    conversion: LeaveConversion
    month: string
    name: string
    names: ReadonlyMap<number, string>
    onChanged: () => Promise<void>
}

function CancelDialog({ conversion, month, name, names, onChanged }: CancelDialogProps): React.ReactElement {
    const [open, setOpen] = useState(false)
    const [busy, setBusy] = useState(false)

    const cancel = async () => {
        setBusy(true)
        try {
            await cancelLeaveConversion(conversion.id)
            toast.success("Uang cuti dibatalkan", {
                description: `${conversion.days} hari dikembalikan ke sisa cuti ${name}.`,
            })
        } catch (error) {
            toast.error("Gagal membatalkan uang cuti", {
                description:
                    error instanceof LeaveConversionApiError
                        ? cancelRefusal(error, month, names)
                        : "Server tidak dapat dihubungi. Silakan coba lagi.",
            })
        }
        setBusy(false)
        setOpen(false)
        await onChanged()
    }

    return (
        <Dialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
            <DialogTrigger asChild>
                <Button
                    variant="outline"
                    size="sm"
                    className="text-destructive hover:text-destructive"
                    aria-label={`Batalkan uang cuti ${name}`}
                >
                    Batalkan
                </Button>
            </DialogTrigger>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Batalkan uang cuti?</DialogTitle>
                    <DialogDescription>
                        {conversion.days} hari dikembalikan ke sisa cuti <strong>{name}</strong>, dan baris Cuti
                        diuangkan hilang dari gaji {monthLabel(month)}.
                    </DialogDescription>
                </DialogHeader>
                <DialogFooter className="gap-2">
                    <Button variant="outline" onClick={() => setOpen(false)} disabled={busy}>
                        Tidak
                    </Button>
                    <Button variant="destructive" onClick={() => void cancel()} disabled={busy}>
                        {busy && <Loader2 className="animate-spin" aria-hidden />}
                        Ya, batalkan
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}

function cancelRefusal(error: LeaveConversionApiError, month: string, names: ReadonlyMap<number, string>): string {
    switch (error.code) {
        case "snapshot_exists":
            return `Gaji ${monthLabel(month)} ${names.get(error.employeeID ?? 0) ?? "karyawan"} sudah di-snapshot. Hapus snapshotnya dulu.`
        case "not_found":
            return "Uang cuti ini sudah dibatalkan."
        default:
            return refusalMessage(error, month, names, null)
    }
}
