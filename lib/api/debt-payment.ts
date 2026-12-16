import { saveResponseAsFile } from "@/lib/download"

// Pembayaran Hutang: OCBC BI-FAST upload files paying supplier invoices
// (hutang obat). The proxy fetches the invoices live from Vmedis, keeps the
// suppliers' bank accounts, and stores every file it makes. Amounts are
// decimal strings, as the proxy sends them, so they go back unchanged.

export interface SupplierRef {
    vmedisId: number
    name: string
}

export interface BankAccount {
    bankBIC: string
    bankName: string
    accountNumber: string
    accountName: string
}

export interface BankAccountInput {
    bankBIC: string
    accountNumber: string
    accountName: string
}

export interface BankParticipant {
    bic: string
    name: string
}

export interface EarlierFile {
    fileId: number
    filename: string
    createdAt: string
}

export interface Debt {
    vmedisId: number
    invoiceNumber: string
    poNumber: string
    invoiceDate: string
    supplier: SupplierRef
    debtTotal: string
    paidTotal: string
    returnTotal: string
    outstanding: string
    inEarlierFiles: EarlierFile[]
}

export interface DebtSupplier {
    vmedisId: number
    name: string
    bankAccount: BankAccount | null
    vmedisAccountHint: string
    accountChangedSinceLastFile: boolean
}

export interface DebtsResponse {
    fetchedAt: string
    debts: Debt[]
    suppliers: DebtSupplier[]
    remarkMaxLen: number
    configured: boolean
    debitAccountNo: string
}

export interface PreviewTransfer {
    supplier: SupplierRef
    invoices: Debt[]
    outstandingTotal: string
    amount: string
    defaultRemark: string
    bankAccount: BankAccount | null
    vmedisAccountHint: string
    accountChangedSinceLastFile: boolean
}

export interface PreviewResponse {
    fetchedAt: string
    transfers: PreviewTransfer[]
    remarkMaxLen: number
}

// A saved payee of manual transfers who is not a supplier.
export interface SavedPayee {
    id: number
    name: string
    bankAccount: BankAccount
    createdAt: string
    updatedAt: string
    updatedByEmail: string
}

export interface PayeeState {
    name: string
    bankAccount: BankAccount
}

// A logged creation (old null), change, or deletion (new null) of a saved
// payee.
export interface PayeeChange {
    changedAt: string
    changedByEmail: string
    old: PayeeState | null
    new: PayeeState | null
}

export interface PayeeInput {
    name: string
    bankAccount: BankAccountInput
}

export interface TransferInput {
    supplierVmedisId?: number
    manual?: boolean
    // A saved payee, paid to its saved account unless bankAccount is sent.
    payeeId?: number
    payeeName?: string
    invoices: { vmedisId: number; outstanding: string }[]
    amount: string
    remark: string
    bankAccount?: BankAccountInput
    saveBankAccount?: boolean
}

export interface CreateFileRequest {
    requestId: string
    valueDate: string
    transfers: TransferInput[]
}

export interface Problem {
    // The transfer's index in the request, or -1 for the request.
    index: number
    field: string
    message: string
}

export interface ChangedInvoice {
    vmedisId: number
    invoiceNumber?: string
    reason: "gone" | "outstanding_changed" | "supplier_changed"
    expected?: string
    current?: string
}

export interface FileSummary {
    id: number
    filename: string
    createdAt: string
    createdByEmail: string
    valueDate: string
    transferCount: number
    invoiceCount: number
    total: string
    payees: string[]
}

export interface FilesResponse {
    files: FileSummary[]
    total: number
    page: number
    pageSize: number
}

export type AccountSource = "saved" | "one_time" | "manual"

export interface FileTransfer {
    position: number
    customerRef: string
    supplier: SupplierRef | null
    payeeId: number | null
    manual: boolean
    payeeName: string
    bankAccount: BankAccount
    accountSource: AccountSource
    amount: string
    outstandingTotal: string
    remark: string
    amountEdited: boolean
    remarkEdited: boolean
    invoices: {
        vmedisId: number
        invoiceNumber: string
        invoiceDate: string
        debtTotal: string
        outstanding: string
    }[]
}

export interface FileDetail extends FileSummary {
    sha256: string
    transfers: FileTransfer[]
}

export interface BankAccountChange {
    changedAt: string
    changedByEmail: string
    old: BankAccount | null
    new: BankAccount
    fileId: number | null
}

// A supplier's saved account, as listed for every supplier.
export interface SavedSupplierBankAccount {
    supplierVmedisId: number
    bankAccount: BankAccount
    updatedByEmail: string
    updatedAt: string
}

export interface SupplierBankAccountResponse {
    supplier: SupplierRef
    bankAccount: BankAccount | null
    vmedisAccountHint: string
    changes: BankAccountChange[]
}

export interface FileFilters {
    from?: string
    to?: string
    createdBy?: string
    q?: string
    page?: number
    pageSize?: number
}

// An error response of the proxy, with what it says went wrong.
export class DebtPaymentApiError extends Error {
    readonly status: number
    readonly problems: Problem[]
    readonly changedInvoices: ChangedInvoice[]

    constructor(status: number, message: string, problems: Problem[] = [], changedInvoices: ChangedInvoice[] = []) {
        super(message)
        this.name = "DebtPaymentApiError"
        this.status = status
        this.problems = problems
        this.changedInvoices = changedInvoices
    }
}

async function toApiError(res: Response): Promise<DebtPaymentApiError> {
    let message = res.statusText || `HTTP ${res.status}`
    let problems: Problem[] = []
    let changedInvoices: ChangedInvoice[] = []

    try {
        const body = await res.json()
        if (typeof body?.error === "string") message = body.error
        if (Array.isArray(body?.problems)) problems = body.problems
        if (Array.isArray(body?.changedInvoices)) changedInvoices = body.changedInvoices
    } catch {
        // Not JSON: keep the status text.
    }

    return new DebtPaymentApiError(res.status, message, problems, changedInvoices)
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await fetch(`/api/debt-payments${path}`, {
        method,
        cache: "no-store",
        headers: body === undefined ? undefined : { "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
    })
    if (!res.ok) {
        throw await toApiError(res)
    }

    if (res.status === 204) return undefined as T
    return await res.json()
}

export function getDebts(): Promise<DebtsResponse> {
    return request("GET", "/debts")
}

export function getBankParticipants(): Promise<BankParticipant[]> {
    return request("GET", "/bank-participants")
}

export function previewTransfers(invoiceIds: number[]): Promise<PreviewResponse> {
    return request("POST", "/preview", { invoiceIds })
}

export function listSupplierBankAccounts(): Promise<SavedSupplierBankAccount[]> {
    return request("GET", "/bank-accounts")
}

export function getSupplierBankAccount(vmedisId: number): Promise<SupplierBankAccountResponse> {
    return request("GET", `/suppliers/${vmedisId}/bank-account`)
}

export function putSupplierBankAccount(vmedisId: number, account: BankAccountInput): Promise<SupplierBankAccountResponse> {
    return request("PUT", `/suppliers/${vmedisId}/bank-account`, account)
}

export function listPayees(): Promise<SavedPayee[]> {
    return request("GET", "/payees")
}

export function createPayee(input: PayeeInput): Promise<SavedPayee> {
    return request("POST", "/payees", input)
}

export function updatePayee(id: number, input: PayeeInput): Promise<SavedPayee> {
    return request("PUT", `/payees/${id}`, input)
}

export function deletePayee(id: number): Promise<void> {
    return request("DELETE", `/payees/${id}`)
}

export function getPayeeChanges(id: number): Promise<PayeeChange[]> {
    return request("GET", `/payees/${id}/changes`)
}

export function listFiles(filters: FileFilters): Promise<FilesResponse> {
    const params = new URLSearchParams()
    for (const [key, value] of Object.entries(filters)) {
        if (value !== undefined && value !== "") params.set(key, String(value))
    }

    return request("GET", `/files?${params}`)
}

export function listFileCreators(): Promise<string[]> {
    return request("GET", "/files/creators")
}

export function getFile(id: number): Promise<FileDetail> {
    return request("GET", `/files/${id}`)
}

// Makes the file and saves it in the browser. Throws DebtPaymentApiError:
// 409 with changedInvoices, 422 with problems, 503 when OCBC is not set up.
export async function createAndDownloadFile(req: CreateFileRequest): Promise<{ fileId: number }> {
    const res = await fetch(`/api/debt-payments/files`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(req),
    })
    if (!res.ok) {
        throw await toApiError(res)
    }

    const fileId = Number(res.headers.get("X-File-Id"))
    await saveResponseAsFile(res, "OCBC_BIFAST_HUTANG.txt")
    return { fileId }
}

// Downloads a stored file again. Throws DebtPaymentApiError.
export async function downloadFile(id: number): Promise<void> {
    const res = await fetch(`/api/debt-payments/files/${id}/download`)
    if (!res.ok) {
        throw await toApiError(res)
    }

    await saveResponseAsFile(res, `OCBC_BIFAST_HUTANG_${id}.txt`)
}

// Amounts in whole cents, so sums of decimal strings are exact.
export function toCents(amount: string | number): number {
    return Math.round(Number(amount) * 100)
}

export function fromCents(cents: number): number {
    return cents / 100
}

// What OCBC writes for a text: upper case, only A-Z 0-9 space , . / - '.
// The proxy does the same; this shows it while typing.
export function sanitizeText(text: string): string {
    return text.toUpperCase().replace(/[^A-Z0-9 ,./'-]/g, "")
}

// The BI-FAST limit of one transfer. Transfers to OCBC accounts have none.
export const maxTransferAmount = 250_000_000

// OCBC's own BIC, and its sharia unit's (OCBC UUS). Accounts at these banks
// are paid by Internal Fund Transfer (IFT), not BI-FAST.
export const ocbcBIC = "NISPIDJA"
export const ocbcSyariahBIC = "SYONIDJ1"

export function isInHouse(bankBIC: string | null | undefined): boolean {
    return bankBIC === ocbcBIC || bankBIC === ocbcSyariahBIC
}
