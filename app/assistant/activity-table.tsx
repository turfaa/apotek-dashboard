import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { toolLabel, type ActivityEntry, type Connection } from "@/lib/api/assistant"

const dateTime = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" })

const outcomeLabels: Record<ActivityEntry["outcome"], string> = {
    ok: "Berhasil",
    error: "Gagal",
    refused: "Ditolak",
    rate_limited: "Terlalu sering",
}

// Tool calls and approval decisions, newest first (FR-11, FR-13).
export function ActivityTable({
    activity,
    connections,
}: {
    activity: ActivityEntry[]
    connections: Connection[]
}): React.ReactElement {
    const clientName = new Map(connections.map((c) => [c.id, c.clientName]))
    return (
        <div className="overflow-x-auto">
            <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead>Waktu</TableHead>
                        <TableHead>Asisten</TableHead>
                        <TableHead>Admin</TableHead>
                        <TableHead>Alat</TableHead>
                        <TableHead>Jenis</TableHead>
                        <TableHead>Hasil</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {activity.map((e) => (
                        <TableRow key={e.id}>
                            <TableCell className="whitespace-nowrap">{dateTime.format(new Date(e.calledAt))}</TableCell>
                            <TableCell>{clientName.get(e.connectionId) ?? "—"}</TableCell>
                            <TableCell>{e.adminEmail}</TableCell>
                            <TableCell>
                                <span className="font-mono text-xs">{e.tool}</span>
                                {toolLabel(e.tool) !== e.tool && (
                                    <span className="block text-xs text-muted-foreground">{toolLabel(e.tool)}</span>
                                )}
                            </TableCell>
                            <TableCell>
                                <Badge variant={e.kind === "write" ? "default" : "secondary"}>
                                    {e.kind === "write" ? "Ubah" : "Baca"}
                                </Badge>
                            </TableCell>
                            <TableCell>
                                <span className={e.outcome === "ok" ? "" : "text-destructive"}>
                                    {outcomeLabels[e.outcome] ?? e.outcome}
                                </span>
                                {e.message && (
                                    <span className="block max-w-sm truncate text-xs text-muted-foreground" title={e.message}>
                                        {e.message}
                                    </span>
                                )}
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </div>
    )
}
