"use client"

import { use, useState } from "react"
import MonthPicker from "@/components/month-picker"
import { EmployeePicker } from "@/components/employee-picker"
import { Employee } from "@/lib/api/employee"
import { 
    SalarySnapshot, 
    deleteSalarySnapshot
} from "@/lib/api/salary"
import { useSalarySnapshots } from "@/lib/api/hooks"
import { Session } from "next-auth"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { BookCheck, Eye, RotateCcw, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { format } from "date-fns"
import { id } from "date-fns/locale"
import { rupiah } from "@/lib/rupiah"
import { useRouter } from "next/navigation"
import { DeleteSnapshotDialog } from "./delete-snapshot-dialog"
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table"
import { RupiahFormatProvider, useRupiahFormat } from "@/lib/rupiah-format-context"
import { RupiahFormatToggle } from "@/components/rupiah-format-toggle"
import { usePrintMode } from "@/lib/print-mode"
import { SlipPdfButton, SlipsZipButton } from "./slip-download"
import { BIFASTDownloadButton } from "./bifast-download"
import { JournalStatusBadge } from "./journal"
import { PostJournalDialog } from "./post-journal-dialog"
import { BulkPostJournalButton } from "./bulk-post-journal-dialog"

interface SnapshotsPageClientProps {
    employeesPromise: Promise<Employee[]>
    sessionPromise: Promise<Session | null>
    searchParamsPromise: Promise<{
        employeeID?: string
        month?: string
    }>
}

function SnapshotsPageClientContent({
    employeesPromise,
    sessionPromise,
    searchParamsPromise,
}: SnapshotsPageClientProps): React.ReactElement {
    const employees = use(employeesPromise)
    const session = use(sessionPromise)
    const searchParams = use(searchParamsPromise)
    const router = useRouter()
    const { format: rupiahFormat } = useRupiahFormat()
    const { isPrintMode } = usePrintMode(session?.user?.role)
    const employeeID = searchParams.employeeID ? parseInt(searchParams.employeeID) : undefined

    const [showDeleteDialog, setShowDeleteDialog] = useState(false)
    const [snapshotToDelete, setSnapshotToDelete] = useState<SalarySnapshot | null>(null)
    const [deleting, setDeleting] = useState(false)
    const [snapshotToPost, setSnapshotToPost] = useState<SalarySnapshot | null>(null)

    const {
        data: snapshots = [],
        isLoading: loading,
        mutate: reloadSnapshots,
    } = useSalarySnapshots(
        searchParams.month,
        employeeID,
        session,
    )

    const handleDeleteSnapshot = async () => {
        if (!snapshotToDelete || !session) return

        setDeleting(true)
        try {
            await deleteSalarySnapshot(snapshotToDelete.id)
            toast.success("Snapshot gaji berhasil dihapus")
            setShowDeleteDialog(false)
            setSnapshotToDelete(null)
        } catch (error) {
            console.error("Failed to delete snapshot:", error)
            toast.error("Gagal menghapus snapshot gaji", {
                description: error instanceof Error ? error.message : undefined,
            })
        } finally {
            setDeleting(false)
            await reloadSnapshots() // Reload the list
        }
    }

    const employeeName = (snapshot: SalarySnapshot | null) =>
        employees.find((emp) => emp.id === snapshot?.employeeID)?.name ?? "Karyawan tidak ditemukan"
    const monthName = (snapshot: SalarySnapshot | null) =>
        snapshot ? format(new Date(snapshot.month + "-01"), "MMMM yyyy", { locale: id }) : ""

    const openDeleteDialog = (snapshot: SalarySnapshot) => {
        setSnapshotToDelete(snapshot)
        setShowDeleteDialog(true)
    }

    const viewSnapshot = (snapshot: SalarySnapshot) => {
        router.push(`/salary/snapshots/${snapshot.id}`)
    }

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row gap-4">
                <div className="flex-1">
                    <label className="text-sm font-medium mb-2 block">
                        Bulan
                    </label>
                    <MonthPicker />
                </div>
                <div className="flex-1">
                    <label className="text-sm font-medium mb-2 block">
                        Karyawan (Opsional)
                    </label>
                    <EmployeePicker employees={employees} />
                </div>
            </div>

            <Card>
                <CardHeader>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <CardTitle>Daftar Snapshot Gaji</CardTitle>
                        <div className="flex flex-wrap items-center gap-4">
                            <RupiahFormatToggle />
                            {!isPrintMode && (
                                <SlipsZipButton
                                    month={searchParams.month}
                                    employeeID={employeeID}
                                    disabled={loading || snapshots.length === 0}
                                />
                            )}
                            {!isPrintMode && (
                                <BulkPostJournalButton
                                    snapshots={snapshots}
                                    employeeName={employeeName}
                                    monthName={monthName}
                                    onPosted={() => reloadSnapshots()}
                                    disabled={loading}
                                />
                            )}
                            {!isPrintMode && (
                                <BIFASTDownloadButton
                                    month={searchParams.month}
                                    employeeID={employeeID}
                                    disabled={loading || snapshots.length === 0}
                                />
                            )}
                        </div>
                    </div>
                </CardHeader>
                <CardContent>
                    {loading ? (
                        <div className="text-center text-muted-foreground py-8">
                            Memuat snapshot gaji...
                        </div>
                    ) : snapshots.length === 0 ? (
                        <div className="text-center text-muted-foreground py-8">
                            Belum ada snapshot gaji
                        </div>
                    ) : (
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Karyawan</TableHead>
                                    <TableHead>Bulan</TableHead>
                                    <TableHead className="text-right">Total (Tanpa Utang)</TableHead>
                                    <TableHead className="text-right">Total</TableHead>
                                    <TableHead>Dibuat</TableHead>
                                    <TableHead>Jurnal Vmedis</TableHead>
                                    <TableHead className="text-right">Aksi</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {snapshots.map((snapshot) => {
                                    const employee = employees.find(emp => emp.id === snapshot.employeeID)
                                    const monthDate = new Date(snapshot.month + "-01")
                                    const monthDisplay = format(monthDate, "MMMM yyyy", { locale: id })
                                    
                                    return (
                                        <TableRow key={snapshot.id}>
                                            <TableCell className="font-medium">
                                                {employee?.name || "Karyawan tidak ditemukan"}
                                            </TableCell>
                                            <TableCell>{monthDisplay}</TableCell>
                                            <TableCell className="text-right">
                                                {rupiah.format(snapshot.salary.totalWithoutDebt, rupiahFormat)}
                                            </TableCell>
                                            <TableCell className="text-right">
                                                {rupiah.format(snapshot.salary.total, rupiahFormat)}
                                            </TableCell>
                                            <TableCell>
                                                {format(snapshot.createdAt, "dd MMM yyyy HH:mm", { locale: id })}
                                            </TableCell>
                                            <TableCell>
                                                <JournalStatusBadge status={snapshot.journalStatus} />
                                            </TableCell>
                                            <TableCell className="text-right">
                                                <div className="flex gap-2 justify-end">
                                                    <Button
                                                        variant="outline"
                                                        size="sm"
                                                        onClick={() => viewSnapshot(snapshot)}
                                                    >
                                                        <Eye className="h-4 w-4" />
                                                    </Button>
                                                    {!isPrintMode && (
                                                        <SlipPdfButton snapshotID={snapshot.id} variant="icon" />
                                                    )}
                                                    {!isPrintMode && snapshot.journalStatus !== "posted" && (
                                                        <Button
                                                            size="sm"
                                                            onClick={() => setSnapshotToPost(snapshot)}
                                                        >
                                                            {snapshot.journalStatus === "partial" ? <RotateCcw /> : <BookCheck />}
                                                            {snapshot.journalStatus === "partial" ? "Ulangi Posting" : "Posting ke Jurnal"}
                                                        </Button>
                                                    )}
                                                    {snapshot.journalStatus === "none" && (
                                                        <Button
                                                            variant="destructive"
                                                            size="sm"
                                                            onClick={() => openDeleteDialog(snapshot)}
                                                            title="Hapus snapshot"
                                                            aria-label="Hapus snapshot"
                                                        >
                                                            <Trash2 className="h-4 w-4" />
                                                        </Button>
                                                    )}
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    )
                                })}
                            </TableBody>
                        </Table>
                    )}
                    {!loading && snapshots.some((s) => s.journalStatus !== "none") && (
                        <p className="mt-3 text-xs text-muted-foreground">
                            &quot;Hapus&quot; tidak tersedia untuk snapshot yang sudah (sebagian) diposting ke Vmedis.
                        </p>
                    )}
                </CardContent>
            </Card>

            <DeleteSnapshotDialog
                open={showDeleteDialog}
                onOpenChange={setShowDeleteDialog}
                snapshot={snapshotToDelete}
                onConfirm={handleDeleteSnapshot}
                deleting={deleting}
            />

            <PostJournalDialog
                open={snapshotToPost !== null}
                onOpenChange={(open) => !open && setSnapshotToPost(null)}
                snapshotID={snapshotToPost?.id ?? null}
                employeeName={employeeName(snapshotToPost)}
                monthDisplay={monthName(snapshotToPost)}
                onPosted={() => reloadSnapshots()}
            />
        </div>
    )
}

export function SnapshotsPageClient({
    employeesPromise,
    sessionPromise,
    searchParamsPromise,
}: SnapshotsPageClientProps): React.ReactElement {
    return (
        <RupiahFormatProvider>
            <SnapshotsPageClientContent
                employeesPromise={employeesPromise}
                sessionPromise={sessionPromise}
                searchParamsPromise={searchParamsPromise}
            />
        </RupiahFormatProvider>
    )
}
