"use client"

import Link from "next/link"
import { use, useEffect, useRef, useState } from "react"
import { EmptyState } from "@/components/empty-state"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Employee } from "@/lib/api/employee"
import { useLeaveConversions } from "@/lib/api/hooks"
import { LeaveConversionApiError } from "@/lib/api/leave-conversions"
import { leaveRows, monthEndLabel, refusalMessage } from "@/lib/leave-conversions"
import { ConvertCard } from "./convert-card"
import { HistoryCard } from "./history-card"

export interface LeaveConversionsPageClientProps {
    month: string
    employeesPromise: Promise<Employee[]>
}

interface ShownRefusal {
    title: string
    message: string
    snapshotID: number | null
}

// Uangkan Cuti for one salary month: pick whose leave to convert, and the
// month's conversions. Rendered with the month as key, so a selection never
// carries over to another month.
export function LeaveConversionsPageClient({
    month,
    employeesPromise,
}: LeaveConversionsPageClientProps): React.ReactElement {
    const employees = use(employeesPromise)
    const names = new Map(employees.map((e) => [e.id, e.name]))
    const { data, error, isLoading, isValidating, mutate } = useLeaveConversions(month)
    const [refusal, setRefusal] = useState<ShownRefusal | null>(null)
    // Remounts the picker, which unticks everyone.
    const [round, setRound] = useState(0)

    const handleChanged = async () => {
        setRefusal(null)
        setRound((r) => r + 1)
        await mutate()
    }

    // Load what changed meanwhile, then say what it was.
    const handleRefused = async (error: unknown) => {
        const fresh = await mutate().catch(() => undefined)

        // Without an answer from the API it may have been saved all the same.
        if (!(error instanceof LeaveConversionApiError) || error.status >= 500) {
            setRefusal({
                title: "Cuti mungkin belum diuangkan",
                message: "Server tidak menjawab dengan benar. Periksa Riwayat di bawah sebelum mencoba lagi.",
                snapshotID: null,
            })
            return
        }
        const about = fresh?.candidates.find((c) => c.employeeID === error.employeeID)
        setRefusal({
            title: "Belum ada cuti yang diuangkan",
            message: refusalMessage(error, month, names, fresh?.candidates ?? null),
            snapshotID: error.code === "snapshot_exists" ? (about?.snapshotID ?? null) : null,
        })
    }

    if (!data) {
        return error && !isLoading ? (
            <EmptyState
                tone="error"
                className="rounded-lg border"
                title="Data cuti gagal dimuat"
                description="Periksa koneksi, lalu coba lagi."
                action={
                    <Button variant="outline" onClick={() => void mutate()} disabled={isValidating}>
                        Coba lagi
                    </Button>
                }
            />
        ) : (
            <LeaveConversionsFallback />
        )
    }

    const rows = leaveRows(data.candidates, data.conversions)
    const nothingToShow = rows.every((r) => r.state === "nothing")

    return (
        <div className="flex flex-col gap-6">
            {refusal && <RefusalAlert refusal={refusal} />}

            {nothingToShow ? (
                <EmptyState
                    className="rounded-lg border"
                    title="Tidak ada cuti yang bisa diuangkan"
                    description={
                        rows.length === 0
                            ? "Belum ada karyawan aktif atau jenis cuti berbayar yang memakai kuota."
                            : `Semua sisa cuti per ${monthEndLabel(month)} sudah habis.`
                    }
                />
            ) : (
                <ConvertCard
                    key={round}
                    month={month}
                    rows={rows}
                    names={names}
                    onConverted={handleChanged}
                    onRefused={handleRefused}
                />
            )}

            <HistoryCard
                month={month}
                conversions={data.conversions}
                candidates={data.candidates}
                names={names}
                onChanged={handleChanged}
            />
        </div>
    )
}

function RefusalAlert({ refusal }: { refusal: ShownRefusal }): React.ReactElement {
    const ref = useRef<HTMLDivElement>(null)
    // The button that caused it may be a screen below.
    useEffect(() => ref.current?.scrollIntoView({ block: "center" }), [refusal])

    return (
        <Alert ref={ref} variant="destructive">
            <AlertTitle>{refusal.title}</AlertTitle>
            <AlertDescription className="flex flex-col items-start gap-3">
                <span>{refusal.message}</span>
                {refusal.snapshotID !== null && (
                    <Button variant="outline" size="sm" className="text-foreground" asChild>
                        <Link href={`/salary/snapshots/${refusal.snapshotID}`}>Lihat snapshot</Link>
                    </Button>
                )}
            </AlertDescription>
        </Alert>
    )
}

export function LeaveConversionsFallback(): React.ReactElement {
    return (
        <div className="flex flex-col gap-6" role="status" aria-busy="true" aria-label="Memuat data cuti">
            <Skeleton className="h-80 w-full rounded-lg" />
            <Skeleton className="h-40 w-full rounded-lg" />
        </div>
    )
}
