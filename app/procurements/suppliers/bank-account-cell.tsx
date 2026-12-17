"use client"

import { BankAccountDialog } from "@/app/procurements/debt-payments/bank-account-dialog"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { SavedSupplierBankAccount } from "@/lib/api/debt-payment"
import { Supplier } from "@/lib/api/supplier"
import { useState } from "react"

export interface SupplierBankAccountCellProps {
    supplier: Supplier
    account: SavedSupplierBankAccount | null
    isLoading: boolean
    failed: boolean
}

// A supplier's saved BI-FAST account (the one Pembayaran Hutang pays to), and
// the button to fill it in or change it. Saving here is always permanent and
// logged, like "Simpan permanen" during a payment.
export function SupplierBankAccountCell({
    supplier,
    account,
    isLoading,
    failed,
}: SupplierBankAccountCellProps): React.ReactElement {
    const [open, setOpen] = useState(false)

    if (isLoading) {
        return <Skeleton className="h-4 w-[160px]" />
    }
    // When the list failed to load, the saved account is unknown, but it can
    // still be filled in: the dialog loads its history on its own.
    const saved = account?.bankAccount ?? null

    return (
        <div className="flex items-start justify-between gap-2">
            {failed ? (
                <span className="text-muted-foreground">-</span>
            ) : saved ? (
                <div className="min-w-0">
                    <div>{saved.bankName || saved.bankBIC}</div>
                    <div className="font-mono">{saved.accountNumber}</div>
                    <div className="text-xs text-muted-foreground">
                        a.n. {saved.accountName}
                    </div>
                </div>
            ) : (
                <span className="italic text-muted-foreground">
                    Belum diisi
                </span>
            )}

            <Button
                size="sm"
                variant="outline"
                className="h-11 shrink-0 md:h-7"
                onClick={() => setOpen(true)}
                aria-label={`${saved || failed ? "Ubah" : "Isi"} rekening ${supplier.name}`}
            >
                {saved || failed ? "Ubah" : "Isi"}
            </Button>

            <BankAccountDialog
                open={open}
                onOpenChange={setOpen}
                mode="supplier"
                supplier={{ vmedisId: supplier.vmedisId, name: supplier.name }}
                payee={null}
                payeeName=""
                current={saved}
                saved={saved}
                vmedisAccountHint={supplier.bankAccountNumber.trim()}
                onDone={() => {}}
            />
        </div>
    )
}
