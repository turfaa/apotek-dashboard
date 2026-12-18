// Numbers and checks for Laporan Pekerjaan (FR-30, FR-31).

import type { WorkLog, WorkType } from "@/lib/api/work"

// Days and hours are the pharmacy's, wherever this runs.
const TIME_ZONE = "Asia/Jakarta"

export interface WorkTypeCount {
    id: number
    name: string
    count: number
}

// One count per kind of work: pieces of work, not entries. Every work type is
// listed, also at 0, and so is a type that was since removed but has work in
// the period.
export function countByWorkType(
    logs: WorkLog[],
    workTypes: Pick<WorkType, "id" | "name">[],
): WorkTypeCount[] {
    const counts = new Map<number, WorkTypeCount>(
        workTypes.map(({ id, name }) => [id, { id, name, count: 0 }]),
    )
    for (const log of logs) {
        for (const { workType } of log.units) {
            const entry = counts.get(workType.id)
            if (entry) entry.count++
            else counts.set(workType.id, { id: workType.id, name: workType.name, count: 1 })
        }
    }
    return [...counts.values()]
}

export interface WorkLogFilter {
    workTypeID: number | null
    employeeID: number | null
    // Matches the patient's name or a result.
    query: string
}

export function filterWorkLogs(
    logs: WorkLog[],
    { workTypeID, employeeID, query }: WorkLogFilter,
): WorkLog[] {
    const q = query.trim().toLowerCase()
    return logs.filter(
        (log) =>
            (workTypeID === null ||
                log.units.some((u) => u.workType.id === workTypeID)) &&
            (employeeID === null || log.employee.id === employeeID) &&
            (q === "" ||
                [log.patientName, ...log.units.map((u) => u.workOutcome)].some(
                    (text) => text.toLowerCase().includes(q),
                )),
    )
}

export interface WorkLogDay {
    // YYYY-MM-DD
    date: string
    logs: WorkLog[]
}

// One group per day, newest first, with the newest entry first in each.
export function groupByDay(logs: WorkLog[]): WorkLogDay[] {
    const days = new Map<string, WorkLog[]>()
    const newestFirst = [...logs].sort(
        (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
    )
    for (const log of newestFirst) {
        const date = jakartaDate(log.createdAt)
        const day = days.get(date)
        if (day) day.push(log)
        else days.set(date, [log])
    }
    return [...days].map(([date, logs]) => ({ date, logs }))
}

export interface EmployeeWork {
    employeeID: number
    name: string
    // Entries, not different patients.
    entries: number
    // Pieces of work per work type ID.
    work: Map<number, number>
    total: number
    compensation: number
}

export function summarizeByEmployee(logs: WorkLog[]): EmployeeWork[] {
    const summaries = new Map<number, EmployeeWork & { multiplier: number }>()
    for (const log of logs) {
        let summary = summaries.get(log.employee.id)
        if (!summary) {
            summary = {
                employeeID: log.employee.id,
                name: log.employee.name,
                entries: 0,
                work: new Map(),
                total: 0,
                compensation: 0,
                multiplier: 0,
            }
            summaries.set(log.employee.id, summary)
        }
        summary.entries++
        for (const unit of log.units) {
            const id = unit.workType.id
            summary.work.set(id, (summary.work.get(id) ?? 0) + 1)
            summary.total++
            summary.multiplier += unit.workMultiplier
        }
    }
    return [...summaries.values()]
        .map(({ multiplier, ...summary }) => ({
            ...summary,
            compensation: multiplier * 1000,
        }))
        .sort((a, b) => a.name.localeCompare(b.name, "id"))
}

// YYYY-MM-DD in Jakarta.
export function jakartaDate(at: Date): string {
    return at.toLocaleDateString("en-CA", { timeZone: TIME_ZONE })
}

// "08.12"
export function timeLabel(at: Date): string {
    return at.toLocaleTimeString("id-ID", {
        timeZone: TIME_ZONE,
        hour: "2-digit",
        minute: "2-digit",
    })
}

// "Hari ini, Kamis 17 Des", "Selasa 15 Des", "Rabu 31 Des 2025".
export function dayLabel(date: string, today: string): string {
    const at = new Date(`${date}T00:00:00Z`)
    const part = (options: Intl.DateTimeFormatOptions) =>
        at.toLocaleDateString("id-ID", { timeZone: "UTC", ...options })
    const year = date.slice(0, 4)
    const label = [
        part({ weekday: "long" }),
        Number(date.slice(8)),
        part({ month: "short" }),
        ...(year === today.slice(0, 4) ? [] : [year]),
    ].join(" ")

    const daysAgo =
        (new Date(`${today}T00:00:00Z`).getTime() - at.getTime()) / 86_400_000
    if (daysAgo === 0) return `Hari ini, ${label}`
    if (daysAgo === 1) return `Kemarin, ${label}`
    return label
}

// The form. Results are kept per work type, also of an unticked one, so
// ticking it again brings them back.
export interface WorkLogDraft {
    employeeID: number | null
    patientName: string
    ticked: number[]
    results: Record<number, string[]>
}

export const emptyWorkLogDraft: WorkLogDraft = {
    employeeID: null,
    patientName: "",
    ticked: [],
    results: {},
}

// The column in apotek-hris is VARCHAR(100), and the API refuses longer names.
export const MAX_PATIENT_NAME = 100

export function resultsOf(draft: WorkLogDraft, workTypeID: number): string[] {
    return draft.results[workTypeID] ?? [""]
}

// What to do next before the form can be saved, or null when it can.
export function missingInDraft(draft: WorkLogDraft): string | null {
    if (draft.employeeID === null) return "Pilih karyawan."
    const name = draft.patientName.trim()
    if (name === "") return "Isi nama pasien."
    if ([...name].length > MAX_PATIENT_NAME) {
        return `Nama pasien maksimal ${MAX_PATIENT_NAME} huruf, sekarang ${[...name].length}.`
    }
    if (draft.ticked.length === 0) return "Pilih minimal satu pekerjaan."
    if (
        draft.ticked.some((id) =>
            resultsOf(draft, id).some((result) => result.trim() === ""),
        )
    ) {
        return "Isi hasil pekerjaan yang dipilih."
    }
    return null
}
