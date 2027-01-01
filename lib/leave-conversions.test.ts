import { test } from "node:test"
import assert from "node:assert/strict"
import type { LeaveConversion, LeaveConversionCandidate } from "./api/leave-conversions"
import { defaultSalaryMonth, leaveRows, monthEndLabel, parseDays, refusalMessage, salaryMonthFrom, selectedRows, selectionTotals } from "./leave-conversions"

const candidate = (employeeID: number, over: Partial<LeaveConversionCandidate> = {}): LeaveConversionCandidate => ({
    employeeID,
    attendanceType: { id: 2, name: "Cuti" },
    remainingDays: 10,
    creditedAfterMonth: 1,
    convertibleDays: 9,
    shiftFee: 1000,
    snapshotID: null,
    ...over,
})
const conversion = (employeeID: number, over: Partial<LeaveConversion> = {}): LeaveConversion => ({
    id: employeeID * 10,
    employeeID,
    attendanceTypeID: 2,
    days: 4,
    snapshotID: null,
    createdByName: "Admin",
    createdAt: "2027-01-01T00:00:00Z",
    ...over,
})
const names = new Map([[1, "Andi"], [2, "Budi"]])

test("the default salary month is the one that just ended, in Jakarta", () => {
    assert.equal(defaultSalaryMonth(new Date("2027-01-01T03:00:00Z")), "2026-12")
    // Already 1 January in Jakarta.
    assert.equal(defaultSalaryMonth(new Date("2026-12-31T18:00:00Z")), "2026-12")
    // The 31st has no counterpart in the month before.
    assert.equal(defaultSalaryMonth(new Date("2026-10-31T03:00:00Z")), "2026-09")
})

test("the month in the URL is used unless it is malformed or hasn't started", () => {
    const now = new Date("2027-01-15T03:00:00Z")
    assert.equal(salaryMonthFrom("2026-11", now), "2026-11")
    assert.equal(salaryMonthFrom("2027-01", now), "2027-01")
    assert.equal(salaryMonthFrom("2027-02", now), "2026-12")
    assert.equal(salaryMonthFrom("2026-13", now), "2026-12")
    assert.equal(salaryMonthFrom(undefined, now), "2026-12")
    assert.equal(salaryMonthFrom(["2026-11", "2026-10"], now), "2026-12")
})

test("the last day of a month", () => {
    assert.equal(monthEndLabel("2026-12"), "31 Desember 2026")
    assert.equal(monthEndLabel("2028-02"), "29 Februari 2028")
})

test("days are whole numbers from 1 to the convertible days", () => {
    assert.equal(parseDays("9", 9), 9)
    assert.equal(parseDays(" 1 ", 9), 1)
    for (const bad of ["", "0", "10", "-1", "1.5", "1,5", "1e0", "abc"]) {
        assert.equal(parseDays(bad, 9), null, bad)
    }
})

test("a row can be ticked only when something can be converted", () => {
    const rows = leaveRows(
        [
            candidate(1),
            candidate(2, { convertibleDays: 0, remainingDays: 1 }),
            candidate(3, { snapshotID: 7 }),
            candidate(4),
        ],
        [conversion(4), conversion(3, { snapshotID: 7 })],
    )
    assert.deepEqual(rows.map((r) => r.state), ["open", "nothing", "snapshotted", "converted"])
    assert.equal(rows[3].convertedDays, 4)
})

test("a conversion of another attendance type leaves the row open", () => {
    const [row] = leaveRows([candidate(1)], [conversion(1, { attendanceTypeID: 3 })])
    assert.equal(row.state, "open")
})

test("selected rows: full days unless lowered, and never a closed row", () => {
    const rows = leaveRows([candidate(1), candidate(2, { remainingDays: 6, convertibleDays: 5 }), candidate(3, { snapshotID: 7 })], [])
    const selected = selectedRows(rows, new Set(["1:2", "2:2", "3:2"]), { "2:2": "3" })
    assert.deepEqual(selected.map((s) => [s.row.candidate.employeeID, s.days, s.remainingAfter, s.total]), [[1, 9, 1, 9000], [2, 3, 3, 3000]])
    assert.deepEqual(selectionTotals(selected), { days: 12, total: 12000, valid: true })

    const invalid = selectedRows(rows, new Set(["1:2"]), { "1:2": "" })
    assert.equal(selectionTotals(invalid).valid, false)
    assert.equal(selectionTotals([]).valid, false)
})

test("a refusal says whose leave it is, and the new balance", () => {
    const fresh = [candidate(2, { remainingDays: 3, convertibleDays: 2 })]
    assert.equal(
        refusalMessage({ code: "balance_changed", employeeID: 2, message: "x" }, "2026-12", names, fresh),
        "Sisa cuti Budi sudah berubah. Sekarang 2 hari bisa diuangkan. Periksa lagi jumlah harinya.",
    )
    assert.equal(
        refusalMessage({ code: "balance_changed", employeeID: 2, message: "x" }, "2026-12", names, null),
        "Sisa cuti Budi sudah berubah. Periksa lagi jumlah harinya.",
    )
    assert.equal(
        refusalMessage({ code: "snapshot_exists", employeeID: 1, message: "x" }, "2026-12", names, null),
        "Gaji Desember 2026 Andi sudah di-snapshot. Pilih bulan lain atau hapus snapshotnya dulu.",
    )
    assert.equal(
        refusalMessage({ code: "already_converted", employeeID: 1, message: "x" }, "2026-12", names, null),
        "Cuti Andi sudah diuangkan ke gaji Desember 2026.",
    )
    assert.equal(refusalMessage({ code: "unknown", employeeID: null, message: "Server menjawab 500" }, "2026-12", names, null), "Server menjawab 500")
})
