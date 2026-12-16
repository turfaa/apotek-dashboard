"use client"

import { useId, useState } from "react"
import { Copy, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { mutate } from "swr"
import { BankCombobox } from "@/components/bank-combobox"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
    debtPaymentPayeesKey,
    supplierBankAccountKey,
    supplierBankAccountsKey,
    useDebtPaymentBankParticipants,
} from "@/lib/api/hooks"
import {
    BankAccount,
    BankAccountInput,
    DebtPaymentApiError,
    SavedPayee,
    SupplierRef,
    createPayee,
    putSupplierBankAccount,
    updatePayee,
} from "@/lib/api/debt-payment"
import { cn } from "@/lib/utils"
import { SupplierBankAccountHistory } from "./bank-account-history"
import { SavedPayeeRef } from "./drafts"

// The account dialogs of the review step:
// - "first": a supplier with no saved account. Saving stores it for next time.
// - "change": a supplier's account, for this transfer only or permanently.
// - "payee": a manual transfer's payee who is not a supplier, typed by the
//   operator: for this transfer only, or saved as a payee for next time.
// - "savedPayee": a saved payee's account, for this transfer only or
//   permanently.
// And outside of a payment, from Daftar Supplier:
// - "supplier": a supplier's account, always saved permanently, with its
//   change log.
export type BankAccountDialogMode = "first" | "change" | "payee" | "savedPayee" | "supplier"

export interface BankAccountDialogResult {
    account: BankAccount
    // Saved as the supplier's or payee's account (before this returns).
    saved: boolean
    // The saved payee, when a payee was saved.
    payee?: SavedPayee
}

export interface BankAccountDialogProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    mode: BankAccountDialogMode
    supplier: SupplierRef | null
    // The saved payee ("savedPayee"), or the typed name to save ("payee").
    payee: SavedPayeeRef | null
    payeeName: string
    // The account to start from: the transfer's current one.
    current: BankAccount | null
    // The saved one, shown when changing.
    saved: BankAccount | null
    vmedisAccountHint: string
    onDone: (result: BankAccountDialogResult) => void
}

interface FieldErrors {
    bankBIC?: string
    accountNumber?: string
    accountName?: string
}

function validate(input: BankAccountInput): FieldErrors {
    const errors: FieldErrors = {}
    if (!input.bankBIC) errors.bankBIC = "Pilih bank."
    if (!/^[0-9]{1,19}$/.test(input.accountNumber)) errors.accountNumber = "Hanya angka, 1 sampai 19 digit."
    if (!input.accountName.trim()) errors.accountName = "Isi nama pemilik rekening."
    else if (input.accountName.trim().length > 100 || !/^[A-Za-z0-9 .,/'-]+$/.test(input.accountName.trim())) {
        errors.accountName = "Maksimal 100 karakter: huruf, angka, spasi dan . , / - '"
    }
    return errors
}

export function BankAccountDialog(props: BankAccountDialogProps): React.ReactElement {
    // Remount the form each time it opens, so it starts from the current account.
    return (
        <Dialog open={props.open} onOpenChange={props.onOpenChange}>
            {props.open && <BankAccountDialogContent {...props} />}
        </Dialog>
    )
}

function BankAccountDialogContent({
    onOpenChange,
    mode,
    supplier,
    payee,
    payeeName,
    current,
    saved,
    vmedisAccountHint,
    onDone,
}: BankAccountDialogProps): React.ReactElement {
    const formId = useId()
    const { data: participants, error: participantsError, isLoading } = useDebtPaymentBankParticipants()

    const [bankBIC, setBankBIC] = useState(current?.bankBIC ?? "")
    // Account numbers are often written with spaces, dots or dashes.
    const [accountNumber, setAccountNumber] = useState(current?.accountNumber ?? "")
    const [accountName, setAccountName] = useState(current?.accountName ?? "")
    // A new payee is saved unless the operator says otherwise; a saved
    // account changes only when asked.
    const [scope, setScope] = useState<"one_time" | "permanent">(mode === "payee" ? "permanent" : "one_time")
    const [errors, setErrors] = useState<FieldErrors>({})
    const [saving, setSaving] = useState(false)
    const [serverError, setServerError] = useState<string>()

    const name = supplier?.name ?? payee?.name ?? (payeeName.trim() || "penerima")
    const title =
        mode === "supplier"
            ? `${saved ? "Ubah" : "Isi"} rekening ${name}`
            : mode === "first"
                ? `Isi rekening ${name}`
                : mode === "change" || mode === "savedPayee"
                    ? `Ubah rekening ${name}`
                    : `Rekening ${name}`
    const description =
        mode === "supplier"
            ? saved
                ? "Rekening baru dipakai untuk pembayaran berikutnya. Perubahannya dicatat."
                : "Rekening disimpan dan dipakai untuk pembayaran hutang ke supplier ini."
            : mode === "first"
                ? "Pertama kali membayar supplier ini. Rekening akan disimpan dan dipakai lagi berikutnya."
                : mode === "change" || mode === "savedPayee"
                    ? saved
                        ? `Tersimpan: ${saved.bankName} · ${saved.accountNumber} · a.n. ${saved.accountName}`
                        : "Belum ada rekening tersimpan."
                    : "Penerima ini bukan supplier di Vmedis."

    const hasScope = mode === "change" || mode === "payee" || mode === "savedPayee"
    const willSave = mode === "first" || mode === "supplier" || (hasScope && scope === "permanent")

    const submit = async (event: React.FormEvent) => {
        event.preventDefault()
        if (saving) return

        const input: BankAccountInput = {
            bankBIC,
            accountNumber: accountNumber.replace(/[\s.-]/g, ""),
            accountName: accountName.trim().replace(/\s+/g, " ").toUpperCase(),
        }
        const found = validate(input)
        setErrors(found)
        if (Object.keys(found).length > 0) return

        const bankName = participants?.find((p) => p.bic === input.bankBIC)?.name ?? input.bankBIC
        const account: BankAccount = { ...input, bankName }

        if (!willSave || (!supplier && mode !== "payee" && !payee)) {
            onDone({ account, saved: false })
            onOpenChange(false)
            return
        }

        if (mode === "payee" && !payeeName.trim()) {
            setServerError("Isi nama penerima dulu agar bisa disimpan.")
            return
        }

        setSaving(true)
        setServerError(undefined)
        try {
            if (supplier) {
                const res = await putSupplierBankAccount(supplier.vmedisId, input)
                await mutate(supplierBankAccountKey(supplier.vmedisId), res, { revalidate: false })
                // The saved account is in res; the list (Daftar Supplier) refreshes in the background.
                void mutate(supplierBankAccountsKey)
                onDone({ account: res.bankAccount ?? account, saved: true })
                toast.success(`Rekening ${supplier.name} disimpan`)
            } else {
                const res = payee
                    ? await updatePayee(payee.id, { name: payee.name, bankAccount: input })
                    : await createPayee({ name: payeeName.trim(), bankAccount: input })
                await mutate(debtPaymentPayeesKey)
                onDone({ account: res.bankAccount, saved: true, payee: res })
                toast.success(payee ? `Rekening ${res.name} disimpan` : `${res.name} disimpan sebagai penerima`)
            }
            onOpenChange(false)
        } catch (err) {
            console.error("Failed to save the bank account:", err)
            if (err instanceof DebtPaymentApiError && err.problems.length > 0) {
                setServerError(err.problems.map((p) => p.message).join(" "))
            } else if (err instanceof DebtPaymentApiError) {
                setServerError(err.status === 401 ? "Anda tidak memiliki akses." : err.message)
            } else {
                setServerError("Server tidak dapat dihubungi. Silakan coba lagi.")
            }
        } finally {
            setSaving(false)
        }
    }

    const copyHint = async () => {
        const digits = vmedisAccountHint.replace(/\D/g, "")
        setAccountNumber(digits)
        try {
            await navigator.clipboard.writeText(vmedisAccountHint)
        } catch {
            // Filling the field is what matters.
        }
    }

    return (
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[520px]">
            <DialogHeader>
                <DialogTitle>{title}</DialogTitle>
                <DialogDescription>{description}</DialogDescription>
            </DialogHeader>

            <form id={formId} onSubmit={submit} className="flex flex-col gap-4">
                {mode !== "payee" && mode !== "savedPayee" && vmedisAccountHint && (
                    <div className="flex flex-wrap items-center gap-2 rounded-md bg-muted px-3 py-2 text-sm">
                        <span className="text-muted-foreground">No. rekening di Vmedis:</span>
                        <span className="font-mono">{vmedisAccountHint}</span>
                        <Button type="button" size="sm" variant="ghost" className="ml-auto h-7" onClick={copyHint}>
                            <Copy className="h-3.5 w-3.5" /> Pakai angkanya
                        </Button>
                    </div>
                )}

                <div className="flex flex-col gap-1.5">
                    <Label htmlFor={`${formId}-bank`}>Bank</Label>
                    <BankCombobox
                        id={`${formId}-bank`}
                        value={bankBIC}
                        onChange={setBankBIC}
                        participants={participants}
                        isLoading={isLoading}
                        error={participantsError}
                        aria-invalid={!!errors.bankBIC}
                    />
                    {errors.bankBIC && <p className="text-sm text-destructive">{errors.bankBIC}</p>}
                </div>

                <div className="flex flex-col gap-1.5">
                    <Label htmlFor={`${formId}-number`}>Nomor rekening</Label>
                    <Input
                        id={`${formId}-number`}
                        inputMode="numeric"
                        autoComplete="off"
                        placeholder="Hanya angka, maks. 19 digit"
                        value={accountNumber}
                        onChange={(e) => setAccountNumber(e.target.value)}
                        aria-invalid={!!errors.accountNumber}
                    />
                    {errors.accountNumber && <p className="text-sm text-destructive">{errors.accountNumber}</p>}
                </div>

                <div className="flex flex-col gap-1.5">
                    <Label htmlFor={`${formId}-name`}>Nama pemilik rekening</Label>
                    <Input
                        id={`${formId}-name`}
                        autoComplete="off"
                        placeholder="Sesuai buku tabungan / rekening koran"
                        value={accountName}
                        onChange={(e) => setAccountName(e.target.value)}
                        aria-invalid={!!errors.accountName}
                    />
                    <p className={cn("text-xs", errors.accountName ? "text-destructive" : "text-muted-foreground")}>
                        {errors.accountName ?? "Huruf, angka, spasi dan . , / - ' saja."}
                    </p>
                </div>

                {mode === "payee" && (
                    <fieldset className="flex flex-col gap-2">
                        <legend className="mb-2 text-sm font-medium">Simpan penerima?</legend>
                        <ScopeOption
                            name={`${formId}-scope`}
                            checked={scope === "permanent"}
                            onSelect={() => setScope("permanent")}
                            title="Simpan sebagai penerima tersimpan"
                            hint={`“${payeeName.trim() || "Penerima"}” dan rekeningnya bisa dipilih lagi di transfer manual berikutnya.`}
                        />
                        <ScopeOption
                            name={`${formId}-scope`}
                            checked={scope === "one_time"}
                            onSelect={() => setScope("one_time")}
                            title="Hanya transfer ini"
                            hint="Penerima tidak disimpan."
                        />
                    </fieldset>
                )}

                {(mode === "change" || mode === "savedPayee") && (
                    <fieldset className="flex flex-col gap-2">
                        <legend className="mb-2 text-sm font-medium">Berlaku untuk</legend>
                        <ScopeOption
                            name={`${formId}-scope`}
                            checked={scope === "one_time"}
                            onSelect={() => setScope("one_time")}
                            title="Hanya transfer ini"
                            hint="Rekening tersimpan tidak berubah."
                        />
                        <ScopeOption
                            name={`${formId}-scope`}
                            checked={scope === "permanent"}
                            onSelect={() => setScope("permanent")}
                            title="Simpan permanen"
                            hint={
                                mode === "change"
                                    ? "Ganti rekening tersimpan; dipakai untuk pembayaran berikutnya. Perubahan dicatat."
                                    : "Ganti rekening tersimpan; dipakai untuk transfer berikutnya."
                            }
                        />
                    </fieldset>
                )}

                {mode === "supplier" && supplier && <SupplierBankAccountHistory vmedisId={supplier.vmedisId} />}

                {serverError && (
                    <Alert variant="destructive">
                        <AlertDescription>{serverError}</AlertDescription>
                    </Alert>
                )}
            </form>

            <DialogFooter className="gap-2">
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
                    Batal
                </Button>
                <Button type="submit" form={formId} disabled={saving}>
                    {saving && <Loader2 className="animate-spin" />}
                    {willSave ? (mode === "payee" ? "Simpan penerima" : "Simpan rekening") : "Pakai rekening ini"}
                </Button>
            </DialogFooter>
        </DialogContent>
    )
}

function ScopeOption({
    name,
    checked,
    onSelect,
    title,
    hint,
}: {
    name: string
    checked: boolean
    onSelect: () => void
    title: string
    hint: string
}): React.ReactElement {
    return (
        <label
            className={cn(
                "flex cursor-pointer items-start gap-3 rounded-md border px-3 py-2.5 text-sm",
                checked && "border-foreground",
            )}
        >
            <input type="radio" name={name} checked={checked} onChange={onSelect} className="mt-1 accent-foreground" />
            <span>
                <span className="font-medium">{title}</span>
                <br />
                <span className="text-muted-foreground">{hint}</span>
            </span>
        </label>
    )
}
