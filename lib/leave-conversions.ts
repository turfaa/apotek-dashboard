// Rows, totals and messages for Uangkan Cuti.

import type { LeaveConversion, LeaveConversionCandidate } from "@/lib/api/leave-conversions"
import { addMonths, isMonth, jakartaMonth, monthLabel } from "./ed-sales"

// The month that just ended: its salary is the one being made.
export function defaultSalaryMonth(now: Date): string {
    return addMonths(jakartaMonth(now), -1)
}

// The month in the URL, or the default one when it is missing, malformed or
// hasn't started yet.
export function salaryMonthFrom(value: string | string[] | undefined, now: Date): string {
    return typeof value === "string" && isMonth(value) && value <= jakartaMonth(now) ? value : defaultSalaryMonth(now)
}

// "31 Desember 2026"
export function monthEndLabel(month: string): string {
    const [year, m] = month.split("-").map(Number)
    return `${new Date(Date.UTC(year, m, 0)).getUTCDate()} ${monthLabel(month)}`
}

// The days typed, or null unless a whole number from 1 to max.
export function parseDays(value: string, max: number): number | null {
    const trimmed = value.trim()
    if (!/^\d+$/.test(trimmed)) return null
    const days = Number(trimmed)
    return days >= 1 && days <= max ? days : null
}

// Why a row can or can't be ticked:
// - open: it can
// - snapshotted: the month's salary has a snapshot
// - converted: converted into this month already
// - nothing: no days left to convert
export type LeaveRowState = "open" | "snapshotted" | "converted" | "nothing"

export interface LeaveRow {
    key: string
    candidate: LeaveConversionCandidate
    state: LeaveRowState
    // Already converted into this month.
    convertedDays: number
}

export function leaveRows(candidates: LeaveConversionCandidate[], conversions: LeaveConversion[]): LeaveRow[] {
    return candidates.map((candidate) => {
        const { employeeID, attendanceType, snapshotID, convertibleDays } = candidate
        const convertedDays =
            conversions.find((c) => c.employeeID === employeeID && c.attendanceTypeID === attendanceType.id)?.days ?? 0

        let state: LeaveRowState = "open"
        if (snapshotID !== null) state = "snapshotted"
        else if (convertedDays > 0) state = "converted"
        else if (convertibleDays < 1) state = "nothing"

        return { key: `${employeeID}:${attendanceType.id}`, candidate, state, convertedDays }
    })
}

export interface SelectedRow {
    row: LeaveRow
    // Null while the days typed aren't valid.
    days: number | null
    remainingAfter: number
    total: number
}

// What a row converts: all its convertible days unless others were typed.
export function rowSelection(row: LeaveRow, typed: string | undefined): SelectedRow {
    const { convertibleDays, remainingDays, shiftFee } = row.candidate
    const days = typed === undefined ? convertibleDays : parseDays(typed, convertibleDays)
    return { row, days, remainingAfter: remainingDays - (days ?? 0), total: (days ?? 0) * shiftFee }
}

export function selectedRows(
    rows: LeaveRow[],
    ticked: ReadonlySet<string>,
    typedDays: Readonly<Record<string, string>>,
): SelectedRow[] {
    return rows
        .filter((row) => row.state === "open" && ticked.has(row.key))
        .map((row) => rowSelection(row, typedDays[row.key]))
}

export interface SelectionTotals {
    days: number
    total: number
    // Something is selected and every number of days is valid.
    valid: boolean
}

export function selectionTotals(selected: SelectedRow[]): SelectionTotals {
    return {
        days: selected.reduce((sum, s) => sum + (s.days ?? 0), 0),
        total: selected.reduce((sum, s) => sum + s.total, 0),
        valid: selected.length > 0 && selected.every((s) => s.days !== null),
    }
}

export interface Refusal {
    code: string
    employeeID: number | null
    message: string
}

// Why nothing was saved, naming the employee it is about. fresh is the
// balance after the refusal, null when it couldn't be loaded.
export function refusalMessage(
    { code, employeeID, message }: Refusal,
    month: string,
    names: ReadonlyMap<number, string>,
    fresh: LeaveConversionCandidate[] | null,
): string {
    const name = (employeeID !== null && names.get(employeeID)) || "karyawan"

    switch (code) {
        case "balance_changed": {
            // With several kinds of leave it isn't known which one changed.
            const own = fresh?.filter((c) => c.employeeID === employeeID) ?? []
            const now = own.length === 1 ? ` Sekarang ${own[0].convertibleDays} hari bisa diuangkan.` : ""
            return `Sisa cuti ${name} sudah berubah.${now} Periksa lagi jumlah harinya.`
        }
        case "snapshot_exists":
            return `Gaji ${monthLabel(month)} ${name} sudah di-snapshot. Pilih bulan lain atau hapus snapshotnya dulu.`
        case "already_converted":
            return `Cuti ${name} sudah diuangkan ke gaji ${monthLabel(month)}.`
        default:
            return message
    }
}
