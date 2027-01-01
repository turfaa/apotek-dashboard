// Uangkan Cuti: remaining leave converted into a month's salary, 1 day = 1
// shift fee (apotek-hris /v1/salary/leave-conversions).

export interface LeaveConversionCandidate {
    employeeID: number
    attendanceType: { id: number; name: string }
    // The balance now.
    remainingDays: number
    // How much of it the monthly credit added after the salary month: that
    // part can't be converted into the month's salary.
    creditedAfterMonth: number
    convertibleDays: number
    // Rupiah per day.
    shiftFee: number
    // The snapshot of the month's salary, which closes the month.
    snapshotID: number | null
}

export interface LeaveConversion {
    id: number
    employeeID: number
    attendanceTypeID: number
    days: number
    // Null until the month's salary is snapshotted; then it can't be cancelled.
    snapshotID: number | null
    createdByName: string
    createdAt: string
}

export interface LeaveConversionsMonth {
    // YYYY-MM
    month: string
    candidates: LeaveConversionCandidate[]
    conversions: LeaveConversion[]
}

export interface LeaveConversionItem {
    employeeID: number
    attendanceTypeID: number
    days: number
}

// A refusal of the API, e.g. code "balance_changed". employeeID is whose
// leave it is about, when it is about one employee's.
export class LeaveConversionApiError extends Error {
    constructor(
        readonly status: number,
        readonly code: string,
        readonly employeeID: number | null,
        message: string,
    ) {
        super(message)
        this.name = "LeaveConversionApiError"
    }
}

async function call(method: string, path: string, body?: unknown): Promise<unknown> {
    const res = await fetch(`/api/salary/leave-conversions${path}`, {
        method,
        headers: body === undefined ? undefined : { "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
    })

    // A cancellation answers 204, without a body.
    const data = await res.json().catch(() => null)
    if (!res.ok) {
        throw new LeaveConversionApiError(
            res.status,
            data?.error ?? "unknown",
            data?.employeeID ?? null,
            data?.message ?? `Server menjawab ${res.status}`,
        )
    }

    return data
}

// What can be converted into the month's salary, and what has been.
export async function getLeaveConversions(month: string): Promise<LeaveConversionsMonth> {
    const raw = (await call("GET", `?month=${encodeURIComponent(month)}`)) as LeaveConversionsMonth
    return {
        ...raw,
        candidates: raw.candidates.map((c) => ({ ...c, shiftFee: Number(c.shiftFee) })),
    }
}

// Saves every item, or none.
export async function createLeaveConversions(month: string, items: LeaveConversionItem[]): Promise<void> {
    await call("POST", "", { month, items })
}

// Cancels a conversion: its days return to the balance.
export async function cancelLeaveConversion(id: number): Promise<void> {
    await call("DELETE", `/${id}`)
}
