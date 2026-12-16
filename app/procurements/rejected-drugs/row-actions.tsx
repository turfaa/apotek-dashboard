"use client"

import { useState } from "react"
import Link from "next/link"
import { MoreHorizontal } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { EditRejectedDrugDialog } from "./edit-rejected-drug-dialog"
import { DeleteRejectedDrugButton } from "./delete-rejected-drug-button"

// One next step per row (Lihat), the rest in a menu (FR-22).
export function RejectedDrugRowActions({
    id,
}: {
    id: string
}): React.ReactElement {
    const [editing, setEditing] = useState(false)
    const [deleting, setDeleting] = useState(false)

    return (
        <div className="flex items-center justify-end gap-1">
            <Button asChild variant="outline" size="sm">
                <Link href={`/procurements/rejected-drugs/${id}`}>Lihat</Link>
            </Button>
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" aria-label="Aksi lain">
                        <MoreHorizontal className="h-4 w-4" />
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={() => setEditing(true)}>
                        Ubah status
                    </DropdownMenuItem>
                    <DropdownMenuItem
                        className="text-destructive focus:text-destructive"
                        onSelect={() => setDeleting(true)}
                    >
                        Hapus
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
            <EditRejectedDrugDialog
                rejectedDrugId={id}
                trigger="none"
                open={editing}
                onOpenChange={setEditing}
            />
            <DeleteRejectedDrugButton
                rejectedDrugId={id}
                trigger="none"
                open={deleting}
                onOpenChange={setDeleting}
            />
        </div>
    )
}
