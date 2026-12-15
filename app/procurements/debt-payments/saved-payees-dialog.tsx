"use client"

import { useState } from "react"
import { History, Loader2, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { mutate } from "swr"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog"
import { debtPaymentPayeesKey, useDebtPaymentPayeeChanges, useDebtPaymentPayees } from "@/lib/api/hooks"
import { BankAccount, DebtPaymentApiError, PayeeState, SavedPayee, deletePayee } from "@/lib/api/debt-payment"
import { formatDateTime } from "./format"

export interface SavedPayeesDialogProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    // A payee was deleted: transfers to it must stop using it.
    onDeleted: (payee: SavedPayee) => void
}

// The saved payees of manual transfers: each one's change log, and deleting
// one. Adding and changing them happens in the account dialog of a transfer.
export function SavedPayeesDialog({ open, onOpenChange, onDeleted }: SavedPayeesDialogProps): React.ReactElement {
    const { data: payees, error, isLoading } = useDebtPaymentPayees()

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-[640px]">
                <DialogHeader>
                    <DialogTitle>Penerima tersimpan</DialogTitle>
                    <DialogDescription>
                        Penerima transfer manual yang bukan supplier. Simpan penerima baru dari &ldquo;Isi rekening&rdquo; di
                        transfer manual. Setiap perubahan dicatat.
                    </DialogDescription>
                </DialogHeader>

                {error && (
                    <Alert variant="destructive">
                        <AlertDescription>Gagal memuat penerima tersimpan.</AlertDescription>
                    </Alert>
                )}
                {isLoading && <Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" />}
                {payees && payees.length === 0 && (
                    <p className="text-sm text-muted-foreground">Belum ada penerima tersimpan.</p>
                )}

                <ul className="flex flex-col gap-3">
                    {payees?.map((p) => <PayeeRow key={p.id} payee={p} onDeleted={onDeleted} />)}
                </ul>
            </DialogContent>
        </Dialog>
    )
}

function PayeeRow({ payee: p, onDeleted }: { payee: SavedPayee; onDeleted: (payee: SavedPayee) => void }): React.ReactElement {
    const [showHistory, setShowHistory] = useState(false)
    const [confirming, setConfirming] = useState(false)
    const [deleting, setDeleting] = useState(false)

    const remove = async () => {
        setDeleting(true)
        try {
            await deletePayee(p.id)
            await mutate(debtPaymentPayeesKey)
            onDeleted(p)
            toast.success(`${p.name} dihapus dari penerima tersimpan`)
        } catch (err) {
            console.error("Failed to delete the saved payee:", err)
            toast.error(
                err instanceof DebtPaymentApiError && err.status === 401
                    ? "Anda tidak memiliki akses."
                    : `Gagal menghapus ${p.name}. Coba lagi.`,
            )
            setDeleting(false)
            setConfirming(false)
        }
    }

    return (
        <li className="rounded-md border p-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                    <div className="font-medium">{p.name}</div>
                    <div className="text-sm">
                        <AccountText account={p.bankAccount} />
                    </div>
                    <div className="text-xs text-muted-foreground">
                        Terakhir diubah {formatDateTime(p.updatedAt)} oleh {p.updatedByEmail}
                    </div>
                </div>
                {!confirming && (
                    <div className="flex gap-1">
                        <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setShowHistory((s) => !s)}
                            aria-expanded={showHistory}
                        >
                            <History /> Riwayat
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setConfirming(true)} aria-label={`Hapus ${p.name}`}>
                            <Trash2 className="text-destructive" /> Hapus
                        </Button>
                    </div>
                )}
            </div>

            {confirming && (
                <div className="mt-3 flex flex-wrap items-center gap-2 rounded-md bg-destructive/10 p-2 text-sm">
                    <span className="flex-[1_1_240px]">
                        Hapus {p.name}? File yang sudah dibuat tidak berubah, dan riwayatnya tetap dicatat.
                    </span>
                    <Button size="sm" variant="outline" onClick={() => setConfirming(false)} disabled={deleting}>
                        Batal
                    </Button>
                    <Button size="sm" variant="destructive" onClick={remove} disabled={deleting}>
                        {deleting && <Loader2 className="animate-spin" />}
                        Ya, hapus
                    </Button>
                </div>
            )}

            {showHistory && <PayeeHistory id={p.id} />}
        </li>
    )
}

function PayeeHistory({ id }: { id: number }): React.ReactElement {
    const { data: changes, error, isLoading } = useDebtPaymentPayeeChanges(id)

    if (isLoading) return <Loader2 className="mt-3 h-4 w-4 animate-spin text-muted-foreground" />
    if (error || !changes) return <p className="mt-3 text-sm text-destructive">Gagal memuat riwayat.</p>

    return (
        <ol className="mt-3 flex flex-col gap-2 border-l pl-3 text-sm">
            {changes.map((c, i) => (
                <li key={i}>
                    <div className="text-xs text-muted-foreground">
                        {formatDateTime(c.changedAt)} · {c.changedByEmail}
                    </div>
                    <ChangeText old={c.old} new={c.new} />
                </li>
            ))}
        </ol>
    )
}

function ChangeText({ old, new: next }: { old: PayeeState | null; new: PayeeState | null }): React.ReactElement {
    if (!old && next) {
        return (
            <div>
                Disimpan: {next.name} · <AccountText account={next.bankAccount} />
            </div>
        )
    }
    if (old && !next) {
        return <div>Dihapus</div>
    }
    if (!old || !next) return <div>-</div>

    const accountChanged =
        old.bankAccount.bankBIC !== next.bankAccount.bankBIC ||
        old.bankAccount.accountNumber !== next.bankAccount.accountNumber ||
        old.bankAccount.accountName !== next.bankAccount.accountName

    return (
        <div className="flex flex-col">
            {old.name !== next.name && (
                <span>
                    Nama: <s className="text-muted-foreground">{old.name}</s> → {next.name}
                </span>
            )}
            {accountChanged && (
                <span>
                    Rekening:{" "}
                    <s className="text-muted-foreground">
                        <AccountText account={old.bankAccount} />
                    </s>{" "}
                    → <AccountText account={next.bankAccount} />
                </span>
            )}
        </div>
    )
}

function AccountText({ account: a }: { account: BankAccount }): React.ReactElement {
    return (
        <>
            {a.bankName || a.bankBIC} · <span className="font-mono">{a.accountNumber}</span> · a.n. {a.accountName}
        </>
    )
}
