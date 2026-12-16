"use client"

import Link from "next/link"
import { BookCheck, MoreHorizontal, RotateCcw } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { SalarySnapshot } from "@/lib/api/salary"
import { useSlipPdfDownload } from "./slip-download"

interface SnapshotRowActionsProps {
    snapshot: SalarySnapshot
    employeeName: string
    onPost: () => void
    onDelete: () => void
}

// One next step per row, the rest in a menu (FR-22): posting while the
// snapshot isn't fully in the Vmedis journal, otherwise opening it.
export function SnapshotRowActions({
    snapshot,
    employeeName,
    onPost,
    onDelete,
}: SnapshotRowActionsProps): React.ReactElement {
    const slip = useSlipPdfDownload(snapshot.id)
    const href = `/salary/snapshots/${snapshot.id}`
    const status = snapshot.journalStatus
    const deletable = status === "none"

    return (
        <div className="flex items-center justify-end gap-1">
            {status === "posted" ? (
                <Button asChild variant="outline" size="sm">
                    <Link href={href}>Lihat</Link>
                </Button>
            ) : (
                <Button size="sm" onClick={onPost}>
                    {status === "partial" ? <RotateCcw /> : <BookCheck />}
                    {status === "partial" ? "Ulangi Posting" : "Posting ke Jurnal"}
                </Button>
            )}
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" aria-label={`Aksi lain untuk ${employeeName}`}>
                        <MoreHorizontal className="h-4 w-4" />
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                    {status !== "posted" && (
                        <DropdownMenuItem asChild>
                            <Link href={href}>Lihat</Link>
                        </DropdownMenuItem>
                    )}
                    <DropdownMenuItem disabled={slip.pending} onSelect={() => slip.run()}>
                        {slip.pending ? "Menyiapkan PDF…" : "Unduh Slip Gaji (PDF)"}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                        className="text-destructive focus:text-destructive"
                        disabled={!deletable}
                        onSelect={onDelete}
                    >
                        {deletable ? "Hapus" : "Hapus (sudah diposting)"}
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
        </div>
    )
}
