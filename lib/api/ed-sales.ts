import { Session } from "next-auth"
import { fetchAPI } from "./base"

// Penjualan Barang ED: near-expired drugs sold at a discount, and the bonus
// their seller gets in salary (apotek-hris /v1/ed-sales).

export type RecipientSource = "salesman" | "cashier" | "manual"

export interface EmployeeRef {
    id: number
    name: string
}

export interface EDSale {
    id: number
    employee: EmployeeRef
    recipientSource: RecipientSource
    invoiceNumber: string
    idInSale: number
    soldAt: string
    // YYYY-MM
    saleMonth: string
    // YYYY-MM: the month the bonus is paid in.
    salaryMonth: string
    drugCode: string
    drugName: string
    batch: string
    amount: number
    unit: string
    unitPrice: number
    // Rupiah.
    discount: number
    // unitPrice × amount − discount, as recorded.
    base: number
    bonusRate: number
    // How much of the line came back (Retur Penjualan), as last checked, and
    // what that takes off the base. The bonus is effectiveBase × bonusRate.
    returnedAmount: number
    returnedBase: number
    effectiveBase: number
    returnsCheckedAt: string | null
    // More came back after the salary month was snapshotted: nothing paid
    // changes.
    returnedAfterSnapshot: boolean
    bonus: number
    vmedisSalesman: string
    vmedisCashier: string
    createdByEmail: string
    createdByName: string
    createdAt: string
    recipientChangedByEmail: string | null
    // The salary month has a snapshot: the record can't be deleted or reassigned.
    locked: boolean
}

export interface EDSalesSummaryRow {
    employee: EmployeeRef
    lines: number
    base: number
    bonus: number
    snapshotted: boolean
}

export interface EDSalesMonth {
    month: string
    rate: number
    records: EDSale[]
    summary: EDSalesSummaryRow[]
    total: { base: number; bonus: number }
    snapshottedEmployeeIds: number[]
    // The returns couldn't be checked with Vmedis just now: the records show
    // the last checked values.
    returnsUnchecked: boolean
}

export interface EDSaleCandidate {
    invoiceNumber: string
    idInSale: number
    soldAt: string
    drugCode: string
    drugName: string
    batch: string
    amount: number
    unit: string
    unitPrice: number
    discount: number
    base: number
    bonus: number
    salesman: string
    cashier: string
    // How much of the line came back so far; null when unknown.
    returnedAmount: number | null
    // All of it came back: it can't be recorded.
    fullyReturned: boolean
    recipient: EmployeeRef | null
    recipientSource: "salesman" | "cashier" | ""
    alreadyRecorded: boolean
    saleMonth: string
    salaryMonth: string
}

export interface EDSaleCandidates {
    rate: number
    lines: EDSaleCandidate[]
    // Per employee, the months whose salary is snapshotted.
    lockedMonths: { employeeId: number; months: string[] }[]
}

export interface CreateEDSaleLine {
    invoiceNumber: string
    idInSale: number
    // Only for a line whose salesman or cashier is linked to no employee.
    employeeId?: number
}

export interface VmedisAccounts {
    salesmen: string[]
    cashiers: string[]
}

// An error answer of the ED sales API, e.g. code "already_recorded".
export class EDSaleApiError extends Error {
    constructor(
        readonly status: number,
        readonly code: string,
        message: string,
    ) {
        super(message)
        this.name = "EDSaleApiError"
    }
}

const num = (v: unknown): number => (typeof v === "number" ? v : parseFloat(String(v ?? "0")))

function toRecord(r: Record<string, unknown>): EDSale {
    return {
        ...(r as unknown as EDSale),
        amount: num(r.amount),
        unitPrice: num(r.unitPrice),
        discount: num(r.discount),
        base: num(r.base),
        bonusRate: num(r.bonusRate),
        returnedAmount: num(r.returnedAmount),
        returnedBase: num(r.returnedBase),
        // From an HRIS without returns, the bonus is paid on the base.
        effectiveBase: r.effectiveBase === undefined ? num(r.base) : num(r.effectiveBase),
        returnsCheckedAt: (r.returnsCheckedAt as string | null) ?? null,
        returnedAfterSnapshot: Boolean(r.returnedAfterSnapshot),
        bonus: num(r.bonus),
        recipientChangedByEmail: (r.recipientChangedByEmail as string | null) ?? null,
    }
}

function toMonth(raw: Record<string, unknown>): EDSalesMonth {
    const total = (raw.total ?? {}) as Record<string, unknown>
    return {
        month: String(raw.month),
        rate: num(raw.rate),
        records: ((raw.records ?? []) as Record<string, unknown>[]).map(toRecord),
        summary: ((raw.summary ?? []) as Record<string, unknown>[]).map((s) => ({
            employee: s.employee as EmployeeRef,
            lines: num(s.lines),
            base: num(s.base),
            bonus: num(s.bonus),
            snapshotted: Boolean(s.snapshotted),
        })),
        total: { base: num(total.base), bonus: num(total.bonus) },
        snapshottedEmployeeIds: (raw.snapshottedEmployeeIds ?? []) as number[],
        returnsUnchecked: Boolean(raw.returnsUnchecked),
    }
}

function toCandidates(raw: Record<string, unknown>): EDSaleCandidates {
    return {
        rate: num(raw.rate),
        lines: ((raw.lines ?? []) as Record<string, unknown>[]).map((l) => ({
            ...(l as unknown as EDSaleCandidate),
            amount: num(l.amount),
            unitPrice: num(l.unitPrice),
            discount: num(l.discount),
            base: num(l.base),
            bonus: num(l.bonus),
            returnedAmount: l.returnedAmount == null ? null : num(l.returnedAmount),
            fullyReturned: Boolean(l.fullyReturned),
        })),
        lockedMonths: (raw.lockedMonths ?? []) as EDSaleCandidates["lockedMonths"],
    }
}

// Calls the ED sales API from the browser and turns an error answer into an
// EDSaleApiError with its message.
async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await fetch(`/api/ed-sales${path}`, {
        method,
        headers: body === undefined ? undefined : { "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
    })

    const data = await res.json().catch(() => null)
    if (!res.ok) {
        throw new EDSaleApiError(
            res.status,
            data?.code ?? "unknown",
            data?.message ?? `Server menjawab ${res.status}`,
        )
    }

    return data as T
}

// The records whose bonus is paid in the month, on the server.
export async function getEDSalesMonth(
    month: string,
    session?: Session | null,
): Promise<EDSalesMonth> {
    const raw = await fetchAPI<Record<string, unknown>>(
        "GET",
        `/ed-sales?month=${encodeURIComponent(month)}`,
        null,
        { cache: "no-store" },
        { forHRIS: true, session },
    )
    return toMonth(raw)
}

export async function searchEDSaleCandidates(
    query: string,
    from: string,
    until: string,
    // Lines without a discount too, not only discounted ones.
    withoutDiscount: boolean,
    signal?: AbortSignal,
): Promise<EDSaleCandidates> {
    const params = new URLSearchParams({ q: query, from, until })
    if (withoutDiscount) params.set("discounted", "false")
    const res = await fetch(`/api/ed-sales/candidates?${params}`, { signal })
    const data = await res.json().catch(() => null)
    if (!res.ok) {
        throw new EDSaleApiError(res.status, data?.code ?? "unknown", data?.message ?? `Server menjawab ${res.status}`)
    }
    return toCandidates(data)
}

export async function createEDSales(lines: CreateEDSaleLine[]): Promise<EDSale[]> {
    const { records } = await call<{ records: Record<string, unknown>[] }>("POST", "", { lines })
    return records.map(toRecord)
}

export async function deleteEDSale(id: number): Promise<void> {
    await call("DELETE", `/${id}`)
}

export async function changeEDSaleRecipient(id: number, employeeId: number): Promise<EDSale> {
    return toRecord(await call<Record<string, unknown>>("PUT", `/${id}/recipient`, { employeeId }))
}

// The salesmen and cashiers of recent sales, on the server. Empty when they
// can't be loaded: the employee form still works without suggestions.
export async function getVmedisAccounts(session?: Session | null): Promise<VmedisAccounts> {
    try {
        return await fetchAPI<VmedisAccounts>(
            "GET",
            "/ed-sales/vmedis-accounts",
            null,
            { cache: "no-store" },
            { forHRIS: true, session },
        )
    } catch (error) {
        console.error("Failed to load the Vmedis accounts:", error)
        return { salesmen: [], cashiers: [] }
    }
}
