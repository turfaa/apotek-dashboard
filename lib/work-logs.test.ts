import assert from "node:assert/strict"
import { test } from "node:test"
import type { WorkLog, WorkType } from "@/lib/api/work"
import {
    countByWorkType,
    dayLabel,
    emptyWorkLogDraft,
    filterWorkLogs,
    groupByDay,
    missingInDraft,
    summarizeByEmployee,
    timeLabel,
    WorkLogDraft,
} from "./work-logs"

const type = (id: number, name: string): WorkType => ({
    id,
    name,
    outcomeUnit: "",
    multiplier: 1,
    notes: "",
})
const types = [type(1, "Racik"), type(2, "Konsultasi"), type(3, "Antar")]

let nextID = 1
const log = (
    employee: [number, string],
    patientName: string,
    createdAt: string,
    units: [WorkType, string, number][],
): WorkLog => ({
    id: nextID++,
    employee: { id: employee[0], name: employee[1] } as WorkLog["employee"],
    patientName,
    createdAt: new Date(createdAt),
    units: units.map(([workType, workOutcome, workMultiplier]) => ({
        id: nextID++,
        workType,
        workOutcome,
        workMultiplier,
    })),
})

const budi: [number, string] = [2, "Budi"]
const andi: [number, string] = [1, "Andi"]
const logs = [
    // The same work twice in one entry.
    log(budi, "Pasien A", "2026-03-04T02:00:00Z", [
        [types[0], "puyer", 1],
        [types[0], "kapsul", 1],
    ]),
    log(andi, "Pasien B", "2026-03-04T03:30:00Z", [[types[1], "6,5", 1.5]]),
    // 00.30 on 5 March in Jakarta, still 4 March in UTC.
    log(budi, "Pasien A", "2026-03-04T17:30:00Z", [[types[1], "7,1", 0.5]]),
]
const all = { workTypeID: null, employeeID: null, query: "" }

test("counts pieces of work, not entries, and lists every type", () => {
    assert.deepEqual(
        countByWorkType(logs, types).map((c) => [c.name, c.count]),
        [
            ["Racik", 2],
            ["Konsultasi", 2],
            ["Antar", 0],
        ],
    )
})

test("a removed type with work in the period is still counted", () => {
    assert.deepEqual(countByWorkType(logs, [types[0]]), [
        { id: 1, name: "Racik", count: 2 },
        { id: 2, name: "Konsultasi", count: 2 },
    ])
})

test("filters by type, employee, and patient or result", () => {
    const ids = (filter: Partial<typeof all>) =>
        filterWorkLogs(logs, { ...all, ...filter }).map((l) => logs.indexOf(l))
    assert.deepEqual(ids({}), [0, 1, 2])
    assert.deepEqual(ids({ workTypeID: 2 as never }), [1, 2])
    assert.deepEqual(ids({ employeeID: 2 as never }), [0, 2])
    assert.deepEqual(ids({ query: " pasien a " }), [0, 2])
    assert.deepEqual(ids({ query: "6,5" }), [1])
    assert.deepEqual(ids({ query: "budi" }), [])
})

test("groups by Jakarta day, newest first", () => {
    assert.deepEqual(
        groupByDay(logs).map((d) => [d.date, d.logs.map((l) => logs.indexOf(l))]),
        [
            ["2026-03-05", [2]],
            ["2026-03-04", [1, 0]],
        ],
    )
    assert.equal(timeLabel(logs[2].createdAt), "00.30")
})

test("per employee: entries, work per type, total and compensation", () => {
    const [first, second] = summarizeByEmployee(logs)
    assert.equal(first.name, "Andi")
    assert.deepEqual(
        { ...second, work: [...second.work] },
        {
            employeeID: 2,
            name: "Budi",
            // Two entries, though for the same patient.
            entries: 2,
            work: [
                [1, 2],
                [2, 1],
            ],
            total: 3,
            compensation: 2500,
        },
    )
})

test("day headings", () => {
    assert.equal(dayLabel("2026-03-05", "2026-03-05"), "Hari ini, Kamis 5 Mar")
    assert.equal(dayLabel("2026-03-04", "2026-03-05"), "Kemarin, Rabu 4 Mar")
    assert.equal(dayLabel("2026-03-01", "2026-03-05"), "Minggu 1 Mar")
    assert.equal(dayLabel("2025-12-31", "2026-01-01"), "Kemarin, Rabu 31 Des 2025")
})

test("the form says the first thing that is missing", () => {
    let draft: WorkLogDraft = emptyWorkLogDraft
    const next = (change: Partial<WorkLogDraft>) =>
        missingInDraft((draft = { ...draft, ...change }))
    assert.equal(missingInDraft(draft), "Pilih karyawan.")
    assert.equal(next({ employeeID: 1 }), "Isi nama pasien.")
    assert.equal(next({ patientName: "  " }), "Isi nama pasien.")
    assert.equal(
        next({ patientName: "a".repeat(101) }),
        "Nama pasien maksimal 100 huruf, sekarang 101.",
    )
    // Counted in characters, like the database, not in UTF-16 units.
    assert.equal(
        next({ patientName: "😀".repeat(101) }),
        "Nama pasien maksimal 100 huruf, sekarang 101.",
    )
    assert.equal(next({ patientName: "😀".repeat(100) }), "Pilih minimal satu pekerjaan.")
    assert.equal(next({ patientName: " Pasien A " }), "Pilih minimal satu pekerjaan.")
    assert.equal(next({ ticked: [1] }), "Isi hasil pekerjaan yang dipilih.")
    assert.equal(
        next({ results: { 1: ["puyer", " "] } }),
        "Isi hasil pekerjaan yang dipilih.",
    )
    assert.equal(next({ results: { 1: ["puyer", "kapsul"] } }), null)
    // Results of an unticked type don't matter.
    assert.equal(next({ results: { 1: ["puyer"], 2: [""] } }), null)
})
