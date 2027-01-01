"use client"

import { RefreshCw } from "lucide-react"
import { use, useState } from "react"
import { toast } from "sonner"
import { EmptyState } from "@/components/empty-state"
import MonthPicker from "@/components/month-picker"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { Employee } from "@/lib/api/employee"
import { useEmployeeDebts } from "@/lib/api/hooks"
import {
    EmployeeDebtConflictError,
    EmployeeDebtJournal,
    EmployeeDebts,
    SalaryApiError,
    saveEmployeeDebts,
} from "@/lib/api/salary"
import { monthLabel } from "@/lib/ed-sales"
import { DebtChoice, debtRows, momentLabel, pendingAssignments, startingChoice } from "@/lib/employee-debts"
import { rupiah } from "@/lib/rupiah"
import { cn } from "@/lib/utils"
import { Deduction, DeductionsCard } from "./deductions-card"
import { JournalsCard } from "./journals-card"

export interface KasbonPageClientProps {
    month: string
    employeesPromise: Promise<Employee[]>
}

export function KasbonPageClient({ month, employeesPromise }: KasbonPageClientProps): React.ReactElement {
    const employees = use(employeesPromise)
    const { data: debts, error, isValidating, mutate } = useEmployeeDebts(month)

    const startMonth = debts?.startMonth.split("-").map(Number)

    return (
        <div className="flex flex-col gap-6">
            <div className="flex flex-wrap items-end gap-3">
                <div>
                    <p className="mb-2 text-sm font-medium">Bulan gaji</p>
                    <MonthPicker minDate={startMonth && new Date(startMonth[0], startMonth[1] - 1, 1)} />
                </div>
                <Button variant="outline" onClick={() => mutate()} disabled={isValidating}>
                    <RefreshCw className={cn("mr-2 size-4", isValidating && "animate-spin")} aria-hidden />
                    Muat ulang dari Vmedis
                </Button>
                {debts && !error && (
                    <p className="text-sm text-muted-foreground sm:pb-2">
                        Diambil langsung dari Vmedis, {momentLabel(debts.fetchedAt)}
                    </p>
                )}
            </div>

            {/* After an error, older numbers must not be used to deduct. */}
            {error ? (
                <LoadError error={error} retrying={isValidating} onRetry={() => mutate()} />
            ) : debts ? (
                <KasbonForm
                    debts={debts}
                    employees={employees}
                    reloading={isValidating}
                    reload={() => mutate()}
                    onSaved={(saved) => mutate(saved, { revalidate: false })}
                />
            ) : (
                <div className="flex flex-col gap-6" role="status" aria-busy="true" aria-label="Memuat kasbon">
                    <Skeleton className="h-64 w-full rounded-xl" />
                    <Skeleton className="h-64 w-full rounded-xl" />
                </div>
            )}
        </div>
    )
}

function LoadError({ error, retrying, onRetry }: { error: unknown; retrying: boolean; onRetry: () => void }): React.ReactElement {
    // 400: a month debts aren't tracked in. Trying again won't help.
    const badMonth = error instanceof SalaryApiError && error.status === 400

    return (
        <Card>
            <EmptyState
                tone="error"
                title={badMonth ? "Bulan ini tidak bisa dipilih" : "Jurnal tidak bisa diambil dari Vmedis"}
                description={
                    badMonth
                        ? error.message
                        : "Potongan tidak bisa ditambahkan sampai jurnalnya terbaca, supaya utang tidak salah hitung. Coba lagi sebentar lagi."
                }
                action={
                    !badMonth && (
                        <Button variant="outline" onClick={onRetry} disabled={retrying}>
                            Coba lagi
                        </Button>
                    )
                }
            />
        </Card>
    )
}

interface KasbonFormProps {
    debts: EmployeeDebts
    employees: Employee[]
    reloading: boolean
    reload: () => Promise<unknown>
    onSaved: (debts: EmployeeDebts) => void
}

function KasbonForm({ debts, employees, reloading, reload, onSaved }: KasbonFormProps): React.ReactElement {
    // What the admin changed, by journal and by employee.
    const [choices, setChoices] = useState<Record<string, DebtChoice>>({})
    const [edits, setEdits] = useState<Record<number, Partial<Deduction>>>({})
    const [saving, setSaving] = useState(false)
    const [saveError, setSaveError] = useState<unknown>(null)
    const [addedCount, setAddedCount] = useState(0)

    const choose = (journal: EmployeeDebtJournal): DebtChoice => choices[journal.voucherNo] ?? startingChoice(journal)
    const rows = debtRows(debts, choose)
    const assignments = pendingAssignments(debts, choose)
    const nameOf = (id: number) => employees.find((e) => e.id === id)?.name ?? `Karyawan #${id}`

    const save = async (deductions: { employeeID: number; amount: number; expectedDebt: number }[]) => {
        setSaving(true)
        setSaveError(null)
        setAddedCount(0)
        try {
            onSaved(await saveEmployeeDebts(debts.month, { assignments, deductions }))
            setChoices({})
            setEdits({})
            setAddedCount(deductions.length)
            if (deductions.length === 0) toast.success("Pencocokan disimpan")
        } catch (error) {
            console.error("Failed to save employee debts:", error)
            setSaveError(error)
        } finally {
            setSaving(false)
        }
    }

    const loadLatest = async () => {
        await reload()
        setEdits({})
        setSaveError(null)
    }

    if (debts.journals.length === 0 && rows.length === 0) {
        return (
            <div className="flex flex-col gap-6">
                <Card>
                    <EmptyState
                        title={`Tidak ada kasbon untuk ${monthLabel(debts.month)}`}
                        description="Tidak ada jurnal Piutang Pegawai di bulan ini, dan tidak ada sisa dari bulan lalu."
                    />
                </Card>
                <AccountDifference amount={debts.accountDifference} />
            </div>
        )
    }

    // Nothing more can be saved on numbers that are known to be old.
    const busy = saving || reloading || saveError !== null

    return (
        <div className="flex flex-col gap-6">
            {saveError !== null && (
                <SaveError error={saveError} nameOf={nameOf} reloading={reloading} onReload={loadLatest} />
            )}
            {addedCount > 0 && (
                <p role="status" className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800 dark:border-green-900 dark:bg-green-950 dark:text-green-200">
                    Potongan ditambahkan ke gaji {addedCount} karyawan. Lanjutkan di Kalkulator Gaji untuk membuat snapshot.
                </p>
            )}
            <AccountDifference amount={debts.accountDifference} />

            <JournalsCard
                journals={debts.journals}
                employees={employees}
                choose={choose}
                disabled={busy}
                onChoose={(voucherNo, choice) => setChoices((all) => ({ ...all, [voucherNo]: choice }))}
            />
            <DeductionsCard
                month={debts.month}
                rows={rows}
                nameOf={nameOf}
                edits={edits}
                onEdit={(id, edit) => setEdits((all) => ({ ...all, [id]: { ...all[id], ...edit } }))}
                disabled={busy}
                canSaveMatches={assignments.length > 0}
                onSaveMatches={() => save([])}
                onAdd={save}
            />
        </div>
    )
}

function SaveError({
    error,
    nameOf,
    reloading,
    onReload,
}: {
    error: unknown
    nameOf: (employeeID: number) => string
    reloading: boolean
    onReload: () => void
}): React.ReactElement {
    const changes = error instanceof EmployeeDebtConflictError ? error.changes : []
    // HRIS saved nothing: it refused (4xx), or couldn't read Vmedis (502).
    // After any other failure it may have saved.
    const refused = error instanceof SalaryApiError && (error.status < 500 || error.status === 502)

    return (
        <Alert variant="destructive">
            <AlertTitle>
                {changes.length > 0 ? "Utang berubah sejak halaman dibuka" : refused ? "Gagal menyimpan" : "Belum pasti tersimpan"}
            </AlertTitle>
            <AlertDescription className="flex flex-col items-start gap-3">
                {changes.length > 0 ? (
                    <p>
                        {changes.map((c) => (
                            <span key={c.employeeID}>
                                Total utang {nameOf(c.employeeID)} sekarang {rupiah.format(c.debt)}, sebelumnya {rupiah.format(c.expectedDebt)}.{" "}
                            </span>
                        ))}
                        Belum ada potongan yang ditambahkan. Periksa lagi sebelum menyimpan.
                    </p>
                ) : (
                    <p>{refused ? error.message : "Server tidak menjawab dengan benar. Muat angka terbaru untuk melihat apakah sudah tersimpan."}</p>
                )}
                <Button variant="outline" size="sm" className="text-foreground" onClick={onReload} disabled={reloading}>
                    Muat angka terbaru
                </Button>
            </AlertDescription>
        </Alert>
    )
}

// FR-19: the balances here and the account don't add up.
function AccountDifference({ amount }: { amount: number }): React.ReactElement | null {
    if (amount === 0) return null

    return (
        <Alert>
            <AlertTitle>Saldo Piutang Pegawai di Vmedis berbeda</AlertTitle>
            <AlertDescription>
                Saldo di Vmedis {rupiah.format(Math.abs(amount))} {amount > 0 ? "lebih besar" : "lebih kecil"} dari
                yang tercatat di sini. Periksa apakah ada jurnal yang diubah atau diposting langsung di Vmedis.
            </AlertDescription>
        </Alert>
    )
}
