import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table"
import { Table as CuiTable } from "@/cui/components"
import { Table as TableType } from "@/cui/types"
import { EmptyState } from "@/components/empty-state"
import { WorkLog } from "@/lib/api/work"
import { Employee } from "@/lib/api/employee"
import { Skeleton } from "@/components/ui/skeleton"
import { Button } from "@/components/ui/button"
import { Printer } from "lucide-react"
import Link from "next/link"
import { DeleteWorkLogDialog } from "./delete-dialog"

export function WorkLogsTableSkeleton(): React.ReactElement {
    return (
        <div className="rounded-md border">
            <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead>Waktu</TableHead>
                        <TableHead>Karyawan</TableHead>
                        <TableHead>Pasien</TableHead>
                        <TableHead>Pekerjaan</TableHead>
                        <TableHead className="w-24"></TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {Array.from({ length: 5 }).map((_, index) => (
                        <TableRow key={index}>
                            <TableCell>
                                <Skeleton className="h-4 w-32" />
                            </TableCell>
                            <TableCell>
                                <Skeleton className="h-4 w-24" />
                            </TableCell>
                            <TableCell>
                                <Skeleton className="h-4 w-28" />
                            </TableCell>
                            <TableCell>
                                <div className="space-y-2">
                                    <Skeleton className="h-4 w-48" />
                                    <Skeleton className="h-4 w-40" />
                                </div>
                            </TableCell>
                            <TableCell>
                                <div className="flex gap-2">
                                    <Skeleton className="h-9 w-9" />
                                    <Skeleton className="h-9 w-9" />
                                </div>
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </div>
    )
}

interface WorkLogsTableProps {
    workLogsPromise: Promise<WorkLog[]>
    employeesPromise: Promise<Employee[]>
}

export async function WorkLogsTable({
    workLogsPromise,
    employeesPromise,
}: WorkLogsTableProps): Promise<React.ReactElement> {
    const logs = await workLogsPromise
    const employees = await employeesPromise

    const byId = new Map(logs.map((log) => [String(log.id), log]))
    const table: TableType = {
        header: ["Waktu", "Karyawan", "Pasien", "Pekerjaan"],
        rows: logs.map((log) => ({
            id: String(log.id),
            columns: [
                log.createdAt.toLocaleDateString("id-ID", {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                }),
                log.employee.name,
                log.patientName,
                <ul key="units" className="list-disc list-inside">
                    {log.units.map((unit) => (
                        <li key={unit.id}>
                            {unit.workType.name}: {unit.workOutcome}{" "}
                            {unit.workType.outcomeUnit}
                        </li>
                    ))}
                </ul>,
            ],
        })),
    }

    return (
        <div className="md:rounded-md md:border">
            <CuiTable
                table={table}
                cardTitleColumn={1}
                empty={
                    <EmptyState
                        title="Belum ada laporan pekerjaan pada rentang ini"
                        description="Pilih rentang tanggal lain, atau tekan Tambah Laporan."
                    />
                }
                rowActions={[
                    (id) => (
                        <div key={id} className="flex gap-2">
                            <Button
                                asChild
                                variant="ghost"
                                size="icon"
                                aria-label={`Cetak untuk pasien ${byId.get(id)?.patientName ?? ""}`.trim()}
                            >
                                <Link
                                    href={`/api/work-logs/${id}/for-patient`}
                                    target="_blank"
                                    title="Cetak untuk pasien"
                                >
                                    <Printer className="h-4 w-4" />
                                </Link>
                            </Button>
                            <DeleteWorkLogDialog
                                workLogId={Number(id)}
                                employees={employees}
                            />
                        </div>
                    ),
                ]}
            />
        </div>
    )
}
