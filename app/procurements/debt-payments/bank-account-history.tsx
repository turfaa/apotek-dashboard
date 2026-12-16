"use client"

import { Loader2 } from "lucide-react"
import { useSupplierBankAccount } from "@/lib/api/hooks"
import { BankAccount } from "@/lib/api/debt-payment"
import { formatDateTime } from "./format"

// The logged changes of a supplier's saved account, newest first: old → new,
// who and when, and the file whose creation saved it.
export function SupplierBankAccountHistory({ vmedisId }: { vmedisId: number }): React.ReactElement {
    const { data, error, isLoading } = useSupplierBankAccount(vmedisId)

    return (
        <section className="flex flex-col gap-2" aria-labelledby={`bank-account-history-${vmedisId}`}>
            <h3 id={`bank-account-history-${vmedisId}`} className="text-sm font-medium">
                Riwayat perubahan
            </h3>
            {isLoading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" aria-label="Memuat riwayat" />}
            {error && <p className="text-sm text-destructive">Gagal memuat riwayat.</p>}
            {data && data.changes.length === 0 && <p className="text-sm text-muted-foreground">Belum pernah diisi.</p>}
            {data && data.changes.length > 0 && (
                <ol className="flex max-h-48 flex-col gap-2 overflow-y-auto border-l pl-3 text-sm">
                    {data.changes.map((c, i) => (
                        <li key={`${c.changedAt}-${i}`}>
                            <div className="text-xs text-muted-foreground">
                                {formatDateTime(c.changedAt)} · {c.changedByEmail}
                                {c.fileId !== null && ` · saat membuat file #${c.fileId}`}
                            </div>
                            {c.old ? (
                                <div>
                                    <s className="text-muted-foreground">
                                        <AccountText account={c.old} />
                                    </s>{" "}
                                    → <AccountText account={c.new} />
                                </div>
                            ) : (
                                <div>
                                    Diisi: <AccountText account={c.new} />
                                </div>
                            )}
                        </li>
                    ))}
                </ol>
            )}
        </section>
    )
}

function AccountText({ account: a }: { account: BankAccount }): React.ReactElement {
    return (
        <>
            {a.bankName || a.bankBIC} · <span className="font-mono">{a.accountNumber}</span> · a.n. {a.accountName}
        </>
    )
}
