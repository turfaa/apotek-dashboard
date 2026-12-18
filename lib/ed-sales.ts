// Numbers and labels for Penjualan Barang ED.

import type { EDSale, EDSaleCandidate } from "@/lib/api/ed-sales"

// Days and months are the pharmacy's, wherever this runs.
const TIME_ZONE = "Asia/Jakarta"

const MONTHS = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"]
const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"]

// YYYY-MM-DD of the moment, in Jakarta.
export function jakartaDay(date: Date | string): string {
    return new Date(date).toLocaleDateString("en-CA", { timeZone: TIME_ZONE })
}

// YYYY-MM of the moment, in Jakarta.
export function jakartaMonth(date: Date | string): string {
    return jakartaDay(date).slice(0, 7)
}

export function isMonth(value: string | null | undefined): value is string {
    return typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value)
}

// The month n months after month (YYYY-MM).
export function addMonths(month: string, n: number): string {
    const [year, m] = month.split("-").map(Number)
    const index = year * 12 + (m - 1) + n
    return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`
}

// "Desember 2026"
export function monthLabel(month: string): string {
    const [year, m] = month.split("-").map(Number)
    return `${MONTHS[m - 1]} ${year}`
}

// "Des"
export function shortMonthLabel(month: string): string {
    return SHORT_MONTHS[Number(month.split("-")[1]) - 1]
}

// "16 Des" in Jakarta.
export function dayLabel(iso: string): string {
    const [, m, d] = jakartaDay(iso).split("-").map(Number)
    return `${d} ${SHORT_MONTHS[m - 1]}`
}

// "14.20" in Jakarta.
export function timeLabel(iso: string): string {
    return new Date(iso)
        .toLocaleTimeString("en-GB", { timeZone: TIME_ZONE, hour: "2-digit", minute: "2-digit", hour12: false })
        .replace(":", ".")
}

// The discount as a whole percent of the price before it.
export function discountPercent(unitPrice: number, amount: number, discount: number): number {
    const gross = unitPrice * amount
    return gross > 0 ? Math.round((discount / gross) * 100) : 0
}

// "Diskon 20%", or "Tanpa diskon" for a line sold at full price.
export function discountLabel(unitPrice: number, amount: number, discount: number): string {
    return discount > 0 ? `Diskon ${discountPercent(unitPrice, amount, discount)}%` : "Tanpa diskon"
}

// The month a bonus is paid in: the sale's month, or the first later one
// whose salary isn't snapshotted yet. Mirrors apotek-hris.
export function salaryMonthFor(saleMonth: string, lockedMonths: readonly string[]): string {
    let month = saleMonth
    while (lockedMonths.includes(month)) {
        month = addMonths(month, 1)
    }
    return month
}

export const RANGE_PRESETS = ["7 hari terakhir", "30 hari terakhir", "Bulan ini", "Bulan lalu"] as const
export type RangePreset = (typeof RANGE_PRESETS)[number]

// The from and until days (YYYY-MM-DD) of a preset, counted from today
// (YYYY-MM-DD). Every preset is at most 31 days, the most the search takes.
export function presetRange(preset: RangePreset, today: string): { from: string; until: string } {
    const day = (d: Date) => d.toISOString().slice(0, 10)
    const at = new Date(`${today}T00:00:00Z`)
    const daysBefore = (n: number) => day(new Date(at.getTime() - n * 24 * 60 * 60 * 1000))

    switch (preset) {
        case "7 hari terakhir":
            return { from: daysBefore(6), until: today }
        case "30 hari terakhir":
            return { from: daysBefore(29), until: today }
        case "Bulan ini":
            return { from: `${today.slice(0, 7)}-01`, until: today }
        case "Bulan lalu": {
            const month = addMonths(today.slice(0, 7), -1)
            const [year, m] = month.split("-").map(Number)
            const last = new Date(Date.UTC(year, m, 0)).getUTCDate()
            return { from: `${month}-01`, until: `${month}-${String(last).padStart(2, "0")}` }
        }
    }
}

// Where a candidate's recipient comes from, as shown before saving.
export function candidateSourceLabel(c: Pick<EDSaleCandidate, "recipientSource">): string {
    switch (c.recipientSource) {
        case "salesman":
            return "dari Sales"
        case "cashier":
            return "dari Kasir (Sales kosong)"
        default:
            return ""
    }
}

// Where a record's recipient came from.
export function recordSourceLabel(r: Pick<EDSale, "recipientSource" | "recipientChangedByEmail">): string {
    if (r.recipientChangedByEmail) return "diubah admin"
    switch (r.recipientSource) {
        case "salesman":
            return "dari Sales"
        case "cashier":
            return "dari Kasir"
        case "manual":
            return "dipilih manual"
    }
}

// Why a candidate has no recipient yet.
export function unlinkedReason(c: Pick<EDSaleCandidate, "salesman" | "cashier">): string {
    return c.salesman.trim() !== ""
        ? `Sales "${c.salesman}" belum ditautkan ke karyawan`
        : `Kasir "${c.cashier}" belum ditautkan ke karyawan`
}

export interface Selection {
    count: number
    base: number
    bonus: number
}

// The count, total and bonus of the ticked candidates.
export function selectionTotals(candidates: Pick<EDSaleCandidate, "base">[], rate: number): Selection {
    const base = candidates.reduce((sum, c) => sum + c.base, 0)
    return { count: candidates.length, base, bonus: Math.ceil(base * rate) }
}

export const candidateKey = (c: Pick<EDSaleCandidate, "invoiceNumber" | "idInSale">): string =>
    `${c.idInSale}:${c.invoiceNumber}`

export interface RecordFilter {
    // Matches the drug name or the invoice number.
    query: string
    employeeID: number | null
}

export function filterRecords(records: EDSale[], { query, employeeID }: RecordFilter): EDSale[] {
    const q = query.trim().toLowerCase()
    return records.filter(
        (r) =>
            (employeeID === null || r.employee.id === employeeID) &&
            (q === "" || r.drugName.toLowerCase().includes(q) || r.invoiceNumber.toLowerCase().includes(q)),
    )
}
