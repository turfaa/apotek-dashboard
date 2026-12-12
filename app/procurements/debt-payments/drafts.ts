import {
    BankAccount,
    CreateFileRequest,
    Debt,
    PreviewTransfer,
    SupplierRef,
    TransferInput,
    isInHouse,
    maxTransferAmount,
    sanitizeText,
    toCents,
} from "@/lib/api/debt-payment"

// The review step's transfers, as the operator edits them. The proxy checks
// everything again when the file is made; these checks only say early what
// it would refuse.

// Where a transfer's account comes from: the supplier's saved account, one
// typed for this transfer only, a free payee's, or none yet.
export type AccountSource = "saved" | "one_time" | "manual" | "none"

export interface TransferDraft {
    key: string
    manual: boolean
    // Nil for a manual transfer to a payee who is not a supplier, or one
    // whose payee is not picked yet.
    supplier: SupplierRef | null
    // The saved payee of a manual transfer to a payee who is not a supplier,
    // or nil for one typed for this transfer only.
    payee: SavedPayeeRef | null
    payeeName: string
    invoices: Debt[]
    outstandingTotal: string
    // Whole rupiah; null while the field is empty.
    defaultAmount: number | null
    amount: number | null
    defaultRemark: string
    remark: string
    account: BankAccount | null
    accountSource: AccountSource
    vmedisAccountHint: string
    accountChanged: boolean
}

export interface SavedPayeeRef {
    id: number
    name: string
}

let nextKey = 0
export function newKey(prefix: string): string {
    nextKey += 1
    return `${prefix}-${nextKey}`
}

export function draftFromPreview(t: PreviewTransfer): TransferDraft {
    const amount = Number(t.amount)
    return {
        key: `supplier-${t.supplier.vmedisId}`,
        manual: false,
        supplier: t.supplier,
        payee: null,
        payeeName: t.supplier.name,
        invoices: t.invoices,
        outstandingTotal: t.outstandingTotal,
        defaultAmount: amount,
        amount,
        defaultRemark: t.defaultRemark,
        remark: t.defaultRemark,
        account: t.bankAccount,
        accountSource: t.bankAccount ? "saved" : "none",
        vmedisAccountHint: t.vmedisAccountHint,
        accountChanged: t.accountChangedSinceLastFile,
    }
}

export function emptyManualDraft(): TransferDraft {
    return {
        key: newKey("manual"),
        manual: true,
        supplier: null,
        payee: null,
        payeeName: "",
        invoices: [],
        outstandingTotal: "0",
        defaultAmount: null,
        amount: null,
        defaultRemark: "",
        remark: "",
        account: null,
        accountSource: "none",
        vmedisAccountHint: "",
        accountChanged: false,
    }
}

function sameInvoices(a: Debt[], b: Debt[]): boolean {
    return a.length === b.length && a.every((d, i) => d.vmedisId === b[i].vmedisId && d.outstanding === b[i].outstanding)
}

// Builds the supplier transfers of a new preview, keeping what the operator
// already did to a supplier's transfer: an edited remark, a one-time
// account, and an edited amount while the invoices are the same. Manual
// transfers are kept as they are.
export function mergeDrafts(previous: TransferDraft[], preview: PreviewTransfer[]): TransferDraft[] {
    const old = new Map(previous.filter((d) => !d.manual).map((d) => [d.key, d]))

    const supplierDrafts = preview.map((t) => {
        const fresh = draftFromPreview(t)
        const prev = old.get(fresh.key)
        if (!prev) return fresh

        const merged = { ...fresh }
        if (prev.remark !== prev.defaultRemark) merged.remark = prev.remark
        if (prev.amount !== prev.defaultAmount && sameInvoices(prev.invoices, fresh.invoices)) merged.amount = prev.amount
        if (prev.accountSource === "one_time") {
            merged.account = prev.account
            merged.accountSource = "one_time"
        }
        return merged
    })

    return [...supplierDrafts, ...previous.filter((d) => d.manual)]
}

export interface DraftIssue {
    field: "payee" | "account" | "amount" | "remark"
    message: string
}

export function draftIssues(d: TransferDraft, remarkMaxLen: number): DraftIssue[] {
    const issues: DraftIssue[] = []

    if (d.manual && !d.supplier && !d.payee && !d.payeeName.trim()) {
        issues.push({ field: "payee", message: "Pilih penerima." })
    }

    if (!d.account) {
        issues.push({
            field: "account",
            message: d.supplier ? "Rekening supplier ini belum pernah diisi." : "Isi rekening penerima.",
        })
    }

    if (d.amount === null || d.amount <= 0) {
        issues.push({ field: "amount", message: "Nominal harus lebih dari 0." })
    } else if (!Number.isInteger(d.amount)) {
        issues.push({ field: "amount", message: "Nominal harus rupiah bulat, tanpa sen." })
    } else if (d.amount > maxTransferAmount && !isInHouse(d.account?.bankBIC)) {
        issues.push({ field: "amount", message: "Melebihi batas BI-FAST Rp 250.000.000; bayar manual di OCBC." })
    }

    const remark = sanitizeText(d.remark).trim()
    if (!remark) {
        issues.push({ field: "remark", message: "Isi berita transfer (huruf, angka, spasi, atau , . / - ')." })
    } else if (remark.length > remarkMaxLen) {
        issues.push({ field: "remark", message: `Maksimal ${remarkMaxLen} karakter.` })
    }

    return issues
}

export function toTransferInput(d: TransferDraft): TransferInput {
    const input: TransferInput = {
        invoices: d.invoices.map((inv) => ({ vmedisId: inv.vmedisId, outstanding: inv.outstanding })),
        amount: String(d.amount ?? 0),
        remark: d.remark,
    }

    if (d.supplier) input.supplierVmedisId = d.supplier.vmedisId
    if (d.manual) {
        input.manual = true
        if (d.payee) input.payeeId = d.payee.id
        else if (!d.supplier) input.payeeName = d.payeeName.trim()
    }

    // A saved account (the supplier's or saved payee's) is looked up by the
    // proxy; any other is sent.
    if (d.account && d.accountSource !== "saved") {
        input.bankAccount = {
            bankBIC: d.account.bankBIC,
            accountNumber: d.account.accountNumber,
            accountName: d.account.accountName,
        }
    }

    return input
}

export function toCreateFileRequest(requestId: string, valueDate: string, drafts: TransferDraft[]): CreateFileRequest {
    return { requestId, valueDate, transfers: drafts.map(toTransferInput) }
}

export function totalCents(drafts: TransferDraft[]): number {
    return drafts.reduce((sum, d) => sum + toCents(d.amount ?? 0), 0)
}

// Today in Asia/Jakarta, YYYY-MM-DD.
export function todayInJakarta(): string {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date())
}
