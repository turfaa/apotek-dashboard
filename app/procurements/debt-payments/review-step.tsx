"use client"

import { useId, useState } from "react"
import Link from "next/link"
import { AlertTriangle, ArrowLeft, Loader2, Plus, Trash2, Users } from "lucide-react"
import { toast } from "sonner"
import { SupplierCombobox } from "@/components/purchase-order-letter/supplier-combobox"
import { RupiahInput } from "@/components/rupiah-input"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useDebtPaymentPayees, useSuppliers } from "@/lib/api/hooks"
import {
    BankAccount,
    DebtPaymentApiError,
    Problem,
    createAndDownloadFile,
    fromCents,
    getSupplierBankAccount,
    sanitizeText,
    toCents,
} from "@/lib/api/debt-payment"
import { rupiah } from "@/lib/rupiah"
import { useRupiahFormat } from "@/lib/rupiah-format-context"
import { cn } from "@/lib/utils"
import { BankAccountDialog, BankAccountDialogMode, BankAccountDialogResult } from "./bank-account-dialog"
import { SavedPayeesDialog } from "./saved-payees-dialog"
import {
    TransferDraft,
    draftIssues,
    emptyManualDraft,
    toCreateFileRequest,
    todayInJakarta,
    totalCents,
} from "./drafts"
import { formatDate } from "./format"

export interface ReviewStepProps {
    drafts: TransferDraft[]
    setDrafts: (update: (drafts: TransferDraft[]) => TransferDraft[]) => void
    remarkMaxLen: number
    configured: boolean
    debitAccountNo: string
    onBack: () => void
    // Invoices changed in Vmedis: go back to the list, which reloads.
    onInvoicesChanged: () => void
    // The file was made and downloaded.
    onDone: (fileId: number) => void
    // A saved account changed: the list's supplier data is stale.
    onAccountSaved: () => void
}

interface DialogState {
    key: string
    mode: BankAccountDialogMode
}

export function ReviewStep({
    drafts,
    setDrafts,
    remarkMaxLen,
    configured,
    debitAccountNo,
    onBack,
    onInvoicesChanged,
    onDone,
    onAccountSaved,
}: ReviewStepProps): React.ReactElement {
    const { format: rupiahFormat } = useRupiahFormat()
    const valueDateId = useId()
    const today = todayInJakarta()
    const [valueDate, setValueDate] = useState(today)
    // One per attempt to make a file: a retry after a lost response gets the
    // same file back instead of a second one.
    const [requestId, setRequestId] = useState(() => crypto.randomUUID())
    const [downloading, setDownloading] = useState(false)
    const [serverProblems, setServerProblems] = useState<Problem[]>([])
    const [error, setError] = useState<string>()
    const [dialog, setDialog] = useState<DialogState>()
    const { data: payees } = useDebtPaymentPayees()
    const [payeesOpen, setPayeesOpen] = useState(false)

    const update = (key: string, change: Partial<TransferDraft>) => {
        setServerProblems([])
        setDrafts((ds) => ds.map((d) => (d.key === key ? { ...d, ...change } : d)))
    }

    const issues = drafts.map((d) => draftIssues(d, remarkMaxLen))
    const blocking = issues.filter((list) => list.length > 0).length
    const missingAccounts = drafts.filter((d) => !d.account).length
    const valueDateInvalid = !valueDate || valueDate < today
    const invoiceCount = drafts.reduce((n, d) => n + d.invoices.length, 0)
    const total = fromCents(totalCents(drafts))
    const alreadyPaid = drafts.flatMap((d) => d.invoices.filter((inv) => inv.inEarlierFiles.length > 0))

    const canDownload = configured && drafts.length > 0 && blocking === 0 && !valueDateInvalid && !downloading

    const download = async () => {
        if (!canDownload) return

        setDownloading(true)
        setError(undefined)
        setServerProblems([])
        try {
            const { fileId } = await createAndDownloadFile(toCreateFileRequest(requestId, valueDate, drafts))
            toast.success("File transfer OCBC diunduh", {
                description: `${drafts.length} transfer, total ${rupiah.format(total, rupiahFormat)}. Unggah di OCBC Business → Transaction → File Upload → Non Bulk File Upload, lalu catat pembayaran di Vmedis.`,
                duration: 15000,
            })
            setRequestId(crypto.randomUUID())
            onDone(fileId)
        } catch (err) {
            console.error("Failed to make the OCBC transfer file:", err)
            if (!(err instanceof DebtPaymentApiError)) {
                setError("Server tidak dapat dihubungi. Silakan coba lagi.")
            } else if (err.status === 409) {
                const list = err.changedInvoices.map((c) => c.invoiceNumber || `#${c.vmedisId}`).join(", ")
                toast.error("Data hutang di Vmedis berubah", {
                    description: `Faktur berikut sudah berubah atau lunas: ${list}. Daftar dimuat ulang; pilih lagi.`,
                    duration: 15000,
                })
                onInvoicesChanged()
            } else if (err.status === 422) {
                setServerProblems(err.problems)
                setError("Ada transfer yang belum valid. Periksa pesan di setiap kartu.")
            } else if (err.status === 503) {
                setError("Pengaturan transfer OCBC belum diisi. Hubungi pengelola sistem.")
            } else if (err.status === 401) {
                setError("Anda tidak memiliki akses. Silakan masuk kembali.")
            } else if (err.status === 502) {
                setError("Vmedis tidak dapat dihubungi untuk memeriksa ulang faktur. Coba lagi.")
            } else {
                setError(`Terjadi kesalahan di server (${err.status}): ${err.message}`)
            }
        } finally {
            setDownloading(false)
        }
    }

    const dialogDraft = drafts.find((d) => d.key === dialog?.key)

    const onDialogDone = (result: BankAccountDialogResult) => {
        if (!dialogDraft) return
        if (result.payee) {
            // The saved payee's account now applies to every transfer to it.
            const payee = { id: result.payee.id, name: result.payee.name }
            setDrafts((ds) =>
                ds.map((d) =>
                    d.key === dialogDraft.key || d.payee?.id === payee.id
                        ? { ...d, payee, payeeName: payee.name, account: result.account, accountSource: "saved" }
                        : d,
                ),
            )
        } else if (result.saved) {
            // The saved account now applies to every transfer to this supplier.
            setDrafts((ds) =>
                ds.map((d) =>
                    d.supplier && d.supplier.vmedisId === dialogDraft.supplier?.vmedisId
                        ? { ...d, account: result.account, accountSource: "saved", accountChanged: dialogDraft.accountSource !== "none" || d.accountChanged }
                        : d,
                ),
            )
            onAccountSaved()
        } else {
            update(dialogDraft.key, {
                account: result.account,
                accountSource: dialogDraft.supplier || dialogDraft.payee ? "one_time" : "manual",
            })
        }
    }

    return (
        <div className="flex flex-col gap-5">
            <div>
                <Button variant="link" className="h-auto p-0 text-muted-foreground" onClick={onBack} disabled={downloading}>
                    <ArrowLeft className="h-4 w-4" /> Kembali ke daftar faktur
                </Button>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight">Tinjau Transfer</h2>
                <p className="text-sm text-muted-foreground">
                    Satu transfer per supplier. Nominal dan berita transfer bisa diubah sebelum file dibuat.
                </p>
            </div>

            {!configured && (
                <Alert variant="destructive">
                    <AlertDescription>Pengaturan transfer OCBC belum diisi. File belum bisa dibuat; hubungi pengelola sistem.</AlertDescription>
                </Alert>
            )}

            <div className="flex flex-wrap items-end gap-x-8 gap-y-3 rounded-lg border bg-muted/40 p-4">
                <div className="flex flex-col gap-1.5">
                    <Label htmlFor={valueDateId}>Tanggal transfer</Label>
                    <Input
                        id={valueDateId}
                        type="date"
                        min={today}
                        value={valueDate}
                        onChange={(e) => setValueDate(e.target.value)}
                        className="w-[180px]"
                        aria-invalid={valueDateInvalid}
                    />
                </div>
                <Info label="Dari rekening" value={debitAccountNo ? `OCBC ${debitAccountNo}` : "OCBC"} mono />
                <Info label="Metode" value="BI-FAST (maks. Rp 250 juta per transfer); sesama OCBC lewat transfer internal" />
            </div>

            {alreadyPaid.length > 0 && (
                <Alert>
                    <AlertTriangle className="h-4 w-4" />
                    <AlertTitle>Sebagian faktur sudah pernah masuk file transfer</AlertTitle>
                    <AlertDescription>
                        {alreadyPaid.map((inv) => inv.invoiceNumber).join(", ")} sudah ada di file sebelumnya, tetapi Vmedis masih
                        mencatatnya belum lunas. Pastikan transfer sebelumnya gagal sebelum membayar lagi.
                    </AlertDescription>
                </Alert>
            )}

            {drafts.map((d, i) => (
                <TransferCard
                    key={d.key}
                    draft={d}
                    index={i}
                    remarkMaxLen={remarkMaxLen}
                    issues={issues[i]}
                    serverProblems={serverProblems.filter((p) => p.index === i)}
                    disabled={downloading}
                    onChange={(change) => update(d.key, change)}
                    onRemove={() => setDrafts((ds) => ds.filter((x) => x.key !== d.key))}
                    onAccount={(mode) => setDialog({ key: d.key, mode })}
                    rupiahFormat={rupiahFormat}
                />
            ))}

            <div className="flex flex-wrap gap-2">
                <Button
                    variant="outline"
                    onClick={() => setDrafts((ds) => [...ds, emptyManualDraft()])}
                    disabled={downloading}
                >
                    <Plus /> Tambah transfer manual
                </Button>
                <Button variant="ghost" onClick={() => setPayeesOpen(true)} disabled={downloading}>
                    <Users /> Kelola penerima tersimpan
                </Button>
            </div>

            <SavedPayeesDialog
                open={payeesOpen}
                onOpenChange={setPayeesOpen}
                onDeleted={(payee) =>
                    // Its transfers keep the name and account, for this file only.
                    setDrafts((ds) =>
                        ds.map((d) =>
                            d.payee?.id === payee.id
                                ? { ...d, payee: null, payeeName: payee.name, accountSource: d.account ? "manual" : "none" }
                                : d,
                        ),
                    )
                }
            />

            {(error || serverProblems.some((p) => p.index < 0)) && (
                <Alert variant="destructive">
                    <AlertDescription>
                        {error}
                        {serverProblems
                            .filter((p) => p.index < 0)
                            .map((p) => (
                                <span key={p.field + p.message} className="block">
                                    {p.message}
                                </span>
                            ))}
                    </AlertDescription>
                </Alert>
            )}

            <div className="sticky bottom-0 z-20 -mx-4 border-t bg-background/95 px-4 py-3 backdrop-blur md:-mx-10 md:px-10">
                <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2">
                    <div className="text-sm">
                        <strong>{drafts.length} transfer</strong> · {invoiceCount} faktur
                    </div>
                    <div className="text-sm text-muted-foreground">
                        Total <strong className="text-foreground">{rupiah.format(total, rupiahFormat)}</strong>
                    </div>
                    {missingAccounts > 0 && (
                        <div className="text-sm text-orange-700 dark:text-orange-300">
                            {missingAccounts} penerima belum punya rekening
                        </div>
                    )}
                    {blocking > missingAccounts && (
                        <div className="text-sm text-orange-700 dark:text-orange-300">Ada nominal atau berita yang belum valid</div>
                    )}
                    <Button className="ml-auto" onClick={download} disabled={!canDownload}>
                        {downloading && <Loader2 className="animate-spin" />}
                        {downloading ? "Memeriksa ulang ke Vmedis…" : "Unduh File Transfer OCBC (.txt)"}
                    </Button>
                </div>
            </div>

            <BankAccountDialog
                open={dialog !== undefined && dialogDraft !== undefined}
                onOpenChange={(open) => !open && setDialog(undefined)}
                mode={dialog?.mode ?? "payee"}
                supplier={dialogDraft?.supplier ?? null}
                payee={dialogDraft?.payee ?? null}
                payeeName={dialogDraft?.payeeName ?? ""}
                current={dialogDraft?.account ?? null}
                saved={
                    dialogDraft?.payee
                        ? (payees?.find((p) => p.id === dialogDraft.payee?.id)?.bankAccount ?? null)
                        : dialogDraft?.accountSource === "saved"
                            ? dialogDraft.account
                            : null
                }
                vmedisAccountHint={dialogDraft?.vmedisAccountHint ?? ""}
                onDone={onDialogDone}
            />
        </div>
    )
}

function Info({ label, value, mono }: { label: string; value: string; mono?: boolean }): React.ReactElement {
    return (
        <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">{label}</span>
            <span className={cn("flex h-9 items-center text-sm", mono && "font-mono")}>{value}</span>
        </div>
    )
}

interface TransferCardProps {
    draft: TransferDraft
    index: number
    remarkMaxLen: number
    issues: ReturnType<typeof draftIssues>
    serverProblems: Problem[]
    disabled: boolean
    onChange: (change: Partial<TransferDraft>) => void
    onRemove: () => void
    onAccount: (mode: BankAccountDialogMode) => void
    rupiahFormat: ReturnType<typeof useRupiahFormat>["format"]
}

function TransferCard({
    draft: d,
    index,
    remarkMaxLen,
    issues,
    serverProblems,
    disabled,
    onChange,
    onRemove,
    onAccount,
    rupiahFormat,
}: TransferCardProps): React.ReactElement {
    const amountId = useId()
    const remarkId = useId()
    const [showInvoices, setShowInvoices] = useState(false)

    const issue = (field: string) => issues.find((x) => x.field === field)?.message
    const remarkPreview = sanitizeText(d.remark).trim()
    const amountDiff = d.manual || d.amount === null ? 0 : fromCents(toCents(d.amount) - toCents(d.outstandingTotal))
    const amountEdited = !d.manual && d.amount !== d.defaultAmount
    const remarkEdited = !d.manual && d.remark !== d.defaultRemark
    const summarized = !d.manual && d.invoices.length > 1 && d.defaultRemark === sanitizeText(`Pembayaran ${d.invoices.length} faktur`)

    const missingAccount = !d.account
    const borderClass = d.manual
        ? "border-dashed border-muted-foreground/50"
        : missingAccount
            ? "border-orange-300 dark:border-orange-800"
            : ""

    return (
        <section className={cn("flex flex-col gap-4 rounded-lg border p-4 md:p-5", borderClass)} aria-label={`Transfer ${index + 1}`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="text-base font-semibold">
                            {d.manual ? d.supplier?.name || d.payee?.name || d.payeeName || "Transfer manual" : d.supplier?.name}
                        </span>
                        {d.manual && (
                            <Badge variant="outline" className="border-indigo-300 text-indigo-800 dark:text-indigo-200">
                                Bukan dari Vmedis
                            </Badge>
                        )}
                        {d.accountChanged && d.accountSource === "saved" && (
                            <Badge variant="outline" className="border-orange-300 text-orange-800 dark:text-orange-200">
                                Rekening berubah
                            </Badge>
                        )}
                    </div>
                    {!d.manual && (
                        <div className="mt-0.5 text-sm text-muted-foreground">
                            {d.invoices.length} faktur
                            {d.invoices.length <= 3 && `: ${d.invoices.map((inv) => inv.invoiceNumber).join(", ")}`} · Kekurangan{" "}
                            {rupiah.format(Number(d.outstandingTotal), rupiahFormat)}
                            {d.invoices.length > 3 && (
                                <>
                                    {" "}
                                    ·{" "}
                                    <button type="button" className="underline" onClick={() => setShowInvoices((s) => !s)}>
                                        {showInvoices ? "Sembunyikan faktur" : "Lihat faktur"}
                                    </button>
                                </>
                            )}
                        </div>
                    )}
                    {d.manual && (
                        <div className="mt-0.5 text-sm text-muted-foreground">
                            Pilih supplier atau penerima tersimpan (rekening tersimpan dipakai), atau isi penerima baru.
                        </div>
                    )}
                </div>
                {d.manual && (
                    <Button variant="outline" size="sm" onClick={onRemove} disabled={disabled} aria-label="Hapus transfer manual">
                        <Trash2 /> Hapus
                    </Button>
                )}
            </div>

            {showInvoices && (
                <ul className="grid gap-1 rounded-md bg-muted/50 p-3 text-sm sm:grid-cols-2">
                    {d.invoices.map((inv) => (
                        <li key={inv.vmedisId} className="flex justify-between gap-2">
                            <span>
                                {inv.invoiceNumber} <span className="text-muted-foreground">· {formatDate(inv.invoiceDate)}</span>
                            </span>
                            <span className="tabular-nums">{rupiah.format(Number(inv.outstanding), rupiahFormat)}</span>
                        </li>
                    ))}
                </ul>
            )}

            {d.manual && <PayeePicker draft={d} disabled={disabled} onChange={onChange} />}

            <AccountRow draft={d} disabled={disabled} onAccount={onAccount} />

            <div className="grid gap-4 sm:grid-cols-3">
                <div className="flex flex-col gap-1.5">
                    <Label htmlFor={amountId}>Nominal transfer</Label>
                    <RupiahInput
                        id={amountId}
                        className="text-right"
                        value={d.amount ?? undefined}
                        onChange={(value) => onChange({ amount: value })}
                        disabled={disabled}
                        aria-invalid={!!issue("amount")}
                    />
                    {issue("amount") ? (
                        <p className="text-xs text-destructive">{issue("amount")}</p>
                    ) : amountEdited ? (
                        <p className="text-xs text-orange-700 dark:text-orange-300">
                            Diubah · {rupiah.format(Math.abs(amountDiff), rupiahFormat)} {amountDiff < 0 ? "kurang dari" : "lebih dari"}{" "}
                            Kekurangan ·{" "}
                            <button type="button" className="underline" onClick={() => onChange({ amount: d.defaultAmount })}>
                                Kembalikan
                            </button>
                        </p>
                    ) : (
                        !d.manual && (
                            <p className="text-xs text-muted-foreground">
                                Bawaan: total Kekurangan{amountDiff > 0 ? " (dibulatkan ke atas)" : ""}
                            </p>
                        )
                    )}
                </div>

                <div className="flex flex-col gap-1.5 sm:col-span-2">
                    <Label htmlFor={remarkId}>Berita transfer</Label>
                    <Input
                        id={remarkId}
                        value={d.remark}
                        onChange={(e) => onChange({ remark: e.target.value })}
                        disabled={disabled}
                        aria-invalid={!!issue("remark")}
                        placeholder={d.manual ? "Ditulis operator" : undefined}
                    />
                    <p className={cn("text-xs", issue("remark") ? "text-destructive" : "text-muted-foreground")}>
                        {issue("remark") ?? (
                            <>
                                {remarkPreview.length} / {remarkMaxLen} karakter
                                {remarkPreview !== d.remark.trim() && remarkPreview && <> · ditulis sebagai “{remarkPreview}”</>}
                                {!d.manual && !remarkEdited && summarized && " · daftar nomor faktur terlalu panjang, jadi diringkas"}
                                {!d.manual && !remarkEdited && !summarized && " · otomatis dari nomor faktur"}
                                {remarkEdited && (
                                    <>
                                        {" "}
                                        ·{" "}
                                        <button type="button" className="underline" onClick={() => onChange({ remark: d.defaultRemark })}>
                                            Kembalikan
                                        </button>
                                    </>
                                )}
                            </>
                        )}
                    </p>
                </div>
            </div>

            {serverProblems.length > 0 && (
                <Alert variant="destructive">
                    <AlertDescription>
                        {serverProblems.map((p) => (
                            <span key={p.field + p.message} className="block">
                                {p.message}
                            </span>
                        ))}
                    </AlertDescription>
                </Alert>
            )}
        </section>
    )
}

function AccountRow({
    draft: d,
    disabled,
    onAccount,
}: {
    draft: TransferDraft
    disabled: boolean
    onAccount: (mode: BankAccountDialogMode) => void
}): React.ReactElement | null {
    if (d.manual && !d.supplier && !d.payee && !d.payeeName.trim() && !d.account) return null

    if (!d.account) {
        const isSupplier = d.supplier !== null
        return (
            <div className="flex flex-wrap items-center gap-3 rounded-md bg-orange-50 p-3 dark:bg-orange-950/40">
                <p className="flex-[1_1_320px] text-sm text-orange-800 dark:text-orange-200">
                    {isSupplier
                        ? "Rekening supplier ini belum pernah diisi. Isi dulu sebelum file bisa dibuat."
                        : "Isi rekening penerima sebelum file bisa dibuat."}
                </p>
                <Button size="sm" onClick={() => onAccount(isSupplier ? "first" : "payee")} disabled={disabled}>
                    Isi rekening
                </Button>
            </div>
        )
    }

    return (
        <div className="flex flex-wrap items-center gap-3 rounded-md bg-muted p-3">
            <p className="flex-[1_1_320px] text-sm">
                <span className="text-muted-foreground">Rekening tujuan:</span> <strong>{d.account.bankName}</strong> ·{" "}
                <span className="font-mono">{d.account.accountNumber}</span> · a.n. {d.account.accountName}
                {d.accountSource === "one_time" && (
                    <Badge variant="outline" className="ml-2 border-orange-300 text-orange-800 dark:text-orange-200">
                        Hanya untuk transfer ini
                    </Badge>
                )}
            </p>
            <Button
                size="sm"
                variant="outline"
                onClick={() => onAccount(d.supplier ? "change" : d.payee ? "savedPayee" : "payee")}
                disabled={disabled}
            >
                Ubah rekening
            </Button>
        </div>
    )
}

// A manual transfer's payee: a supplier from the Vmedis supplier list, whose
// saved account is used, a saved payee with its saved account, or a new payee
// typed by the operator (who can save it from the account dialog).
type PayeeKind = "supplier" | "saved" | "new"

function PayeePicker({
    draft: d,
    disabled,
    onChange,
}: {
    draft: TransferDraft
    disabled: boolean
    onChange: (change: Partial<TransferDraft>) => void
}): React.ReactElement {
    const supplierId = useId()
    const savedId = useId()
    const nameId = useId()
    const { data } = useSuppliers()
    const { data: payees, error: payeesError } = useDebtPaymentPayees()
    const [chosenKind, setChosenKind] = useState<PayeeKind>(
        d.supplier ? "supplier" : d.payee ? "saved" : d.payeeName ? "new" : "supplier",
    )
    const [loading, setLoading] = useState(false)

    // A payee saved from the account dialog shows as saved, and a typed name
    // (or that of a payee deleted meanwhile) as new.
    const kind: PayeeKind = d.payee ? "saved" : d.supplier ? "supplier" : d.payeeName ? "new" : chosenKind

    const suppliers = (data?.suppliers ?? []).map(({ vmedisId, name }) => ({ vmedisId, name }))
    // The combobox keys options by vmedisId; here it is the payee's ID.
    const payeeOptions = (payees ?? []).map(({ id, name }) => ({ vmedisId: id, name }))

    const cleared: Partial<TransferDraft> = {
        supplier: null,
        payee: null,
        payeeName: "",
        account: null,
        accountSource: "none",
        vmedisAccountHint: "",
    }

    const choose = (next: PayeeKind) => {
        if (next === kind) return
        setChosenKind(next)
        onChange(cleared)
    }

    const pickSupplier = async (vmedisId: number | null) => {
        const supplier = suppliers.find((s) => s.vmedisId === vmedisId)
        if (!supplier) {
            onChange(cleared)
            return
        }

        onChange({ ...cleared, supplier })
        setLoading(true)
        try {
            const res = await getSupplierBankAccount(supplier.vmedisId)
            const account: BankAccount | null = res.bankAccount
            onChange({
                supplier,
                account,
                accountSource: account ? "saved" : "none",
                vmedisAccountHint: res.vmedisAccountHint,
            })
        } catch (err) {
            console.error("Failed to load the supplier's bank account:", err)
            toast.error("Gagal memuat rekening supplier. Coba pilih lagi.")
        } finally {
            setLoading(false)
        }
    }

    const pickPayee = (id: number | null) => {
        const payee = payees?.find((p) => p.id === id)
        if (!payee) {
            onChange(cleared)
            return
        }

        onChange({
            ...cleared,
            payee: { id: payee.id, name: payee.name },
            payeeName: payee.name,
            account: payee.bankAccount,
            accountSource: "saved",
        })
    }

    const kinds: { kind: PayeeKind; label: string }[] = [
        { kind: "supplier", label: "Supplier" },
        { kind: "saved", label: "Penerima tersimpan" },
        { kind: "new", label: "Penerima baru" },
    ]

    return (
        <div className="flex flex-wrap items-end gap-3">
            <div className="flex gap-1 rounded-md border p-1" role="group" aria-label="Jenis penerima">
                {kinds.map((k) => (
                    <Button
                        key={k.kind}
                        type="button"
                        size="sm"
                        variant={kind === k.kind ? "secondary" : "ghost"}
                        onClick={() => choose(k.kind)}
                        disabled={disabled}
                        aria-pressed={kind === k.kind}
                    >
                        {k.label}
                    </Button>
                ))}
            </div>

            {kind === "supplier" && (
                <div className="flex min-w-[240px] flex-1 flex-col gap-1.5">
                    <Label htmlFor={supplierId}>Penerima</Label>
                    <SupplierCombobox
                        id={supplierId}
                        suppliers={suppliers}
                        value={d.supplier?.vmedisId ?? null}
                        onChange={pickSupplier}
                        placeholder={data ? "Pilih supplier" : "Memuat supplier…"}
                        disabled={disabled || loading || !data}
                    />
                </div>
            )}

            {kind === "saved" && (
                <div className="flex min-w-[240px] flex-1 flex-col gap-1.5">
                    <Label htmlFor={savedId}>Penerima</Label>
                    <SupplierCombobox
                        id={savedId}
                        suppliers={payeeOptions}
                        value={d.payee?.id ?? null}
                        onChange={pickPayee}
                        placeholder={
                            payeesError
                                ? "Gagal memuat penerima tersimpan"
                                : !payees
                                    ? "Memuat penerima tersimpan…"
                                    : payees.length === 0
                                        ? "Belum ada; simpan dari Penerima baru"
                                        : "Pilih penerima tersimpan"
                        }
                        disabled={disabled || !payees || payees.length === 0}
                    />
                </div>
            )}

            {kind === "new" && (
                <div className="flex min-w-[240px] flex-1 flex-col gap-1.5">
                    <Label htmlFor={nameId}>Nama penerima</Label>
                    <Input
                        id={nameId}
                        value={d.payeeName}
                        onChange={(e) => onChange({ payeeName: e.target.value })}
                        disabled={disabled}
                        placeholder="Mis. nama toko atau orang"
                    />
                </div>
            )}
            {loading && <Loader2 className="mb-2.5 h-4 w-4 animate-spin text-muted-foreground" />}
        </div>
    )
}

export function DoneBanner({ fileId }: { fileId: number }): React.ReactElement {
    return (
        <Alert>
            <AlertTitle>File transfer dibuat</AlertTitle>
            <AlertDescription>
                Unggah di OCBC Business → Transaction → File Upload → Non Bulk File Upload, lalu catat pembayarannya di
                Vmedis (Bayar). File bisa diunduh lagi dari{" "}
                <Link className="underline" href={`/procurements/debt-payments/history?file=${fileId}`}>
                    Riwayat File
                </Link>
                .
            </AlertDescription>
        </Alert>
    )
}
