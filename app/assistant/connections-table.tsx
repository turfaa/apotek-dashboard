"use client"

import { Badge } from "@/components/ui/badge"
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { accessLabel, includesExplorer, includesPayroll, type Connection } from "@/lib/api/assistant"
import { Unplug } from "lucide-react"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { toast } from "sonner"

const dateTime = new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
})

function formatTime(value: string | null): string {
    return value ? dateTime.format(new Date(value)) : "Belum pernah"
}

const endReasons: Record<string, string> = {
    disconnected: "Diputuskan",
    refresh_token_reused: "Diputuskan otomatis: token dipakai ulang",
}

export function ConnectionsTable({ connections }: { connections: Connection[] }): React.ReactElement {
    return (
        <div className="overflow-x-auto">
            <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead>Aplikasi</TableHead>
                        <TableHead>Admin</TableHead>
                        <TableHead>Akses</TableHead>
                        <TableHead>Terhubung</TableHead>
                        <TableHead>Terakhir dipakai</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead></TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {connections.map((c) => (
                        <TableRow key={c.id}>
                            <TableCell className="font-medium">{c.clientName}</TableCell>
                            <TableCell>{c.adminName || c.adminEmail}</TableCell>
                            <TableCell>
                                <div className="flex flex-col">
                                    <span>{accessLabel(c.scopes)}</span>
                                    {includesPayroll(c.scopes) && (
                                        <span className="text-xs text-muted-foreground">
                                            Termasuk gaji, jurnal, dan rekening bank
                                        </span>
                                    )}
                                    {includesExplorer(c.scopes) && (
                                        <Badge variant="outline" className="mt-1 w-fit">
                                            Riset Vmedis
                                        </Badge>
                                    )}
                                </div>
                            </TableCell>
                            <TableCell>{formatTime(c.createdAt)}</TableCell>
                            <TableCell>{formatTime(c.lastUsedAt)}</TableCell>
                            <TableCell>
                                {c.endedAt ? (
                                    <Badge variant="secondary">
                                        {endReasons[c.endReason] ?? "Berakhir"} · {formatTime(c.endedAt)}
                                    </Badge>
                                ) : (
                                    <Badge>Aktif</Badge>
                                )}
                            </TableCell>
                            <TableCell className="text-right">
                                {!c.endedAt && <DisconnectButton connection={c} />}
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </div>
    )
}

function DisconnectButton({ connection }: { connection: Connection }): React.ReactElement {
    const [busy, setBusy] = useState(false)
    const router = useRouter()

    async function disconnect(): Promise<void> {
        setBusy(true)
        try {
            const res = await fetch(`/api/assistant/connections/${encodeURIComponent(connection.id)}`, {
                method: "DELETE",
            })
            if (!res.ok) {
                throw new Error(`status ${res.status}`)
            }
            toast.success(`${connection.clientName} diputuskan`)
            router.refresh()
        } catch {
            toast.error("Gagal memutuskan koneksi. Coba lagi.")
        } finally {
            setBusy(false)
        }
    }

    return (
        <AlertDialog>
            <AlertDialogTrigger asChild>
                <Button variant="outline" size="sm" className="h-11 text-destructive hover:text-destructive">
                    <Unplug className="h-4 w-4" />
                    Putuskan
                </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>Putuskan {connection.clientName}?</AlertDialogTitle>
                    <AlertDialogDescription>
                        Asisten ini tidak dapat lagi membaca data apotek. Untuk memakainya lagi,
                        hubungkan ulang dari aplikasi asisten.
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel>Batal</AlertDialogCancel>
                    <AlertDialogAction onClick={disconnect} disabled={busy}>
                        {busy ? "Memutuskan..." : "Putuskan"}
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    )
}
