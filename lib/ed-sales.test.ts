import { test } from "node:test"
import assert from "node:assert/strict"
import type { EDSale } from "./api/ed-sales"
import {
    addMonths,
    candidateSourceLabel,
    dayLabel,
    discountLabel,
    discountPercent,
    filterRecords,
    isMonth,
    jakartaMonth,
    monthLabel,
    presetRange,
    recordSourceLabel,
    salaryMonthFor,
    selectionTotals,
    timeLabel,
    unlinkedReason,
} from "./ed-sales"

test("months: adding, labels, and Jakarta's month", () => {
    assert.equal(addMonths("2026-12", 1), "2027-01")
    assert.equal(addMonths("2027-01", -1), "2026-12")
    assert.equal(addMonths("2026-03", 14), "2027-05")
    assert.equal(monthLabel("2026-12"), "Desember 2026")
    // 23.30 on the 31st in Jakarta is still December.
    assert.equal(jakartaMonth("2026-12-31T16:30:00Z"), "2026-12")
    assert.equal(jakartaMonth("2026-12-31T17:30:00Z"), "2027-01")
    assert.equal(dayLabel("2026-12-15T18:00:00Z"), "16 Des")
    assert.equal(timeLabel("2026-12-16T07:20:00Z"), "14.20")
    assert.equal(isMonth("2026-12"), true)
    assert.equal(isMonth("2026-13"), false)
    assert.equal(isMonth("2026-1"), false)
    assert.equal(isMonth(null), false)
})

test("the discount is a whole percent of the price before it", () => {
    assert.equal(discountPercent(12_500, 2, 5_000), 20)
    assert.equal(discountPercent(45_000, 1, 5_000), 11)
    assert.equal(discountLabel(12_500, 2, 5_000), "Diskon 20%")
    assert.equal(discountLabel(12_500, 2, 0), "Tanpa diskon")
    assert.equal(discountPercent(0, 1, 5_000), 0)
})

test("the salary month rolls past snapshotted months", () => {
    assert.equal(salaryMonthFor("2026-12", []), "2026-12")
    assert.equal(salaryMonthFor("2026-12", ["2026-11"]), "2026-12")
    assert.equal(salaryMonthFor("2026-12", ["2026-12", "2027-01"]), "2027-02")
})

test("range presets are at most 31 days", () => {
    assert.deepEqual(presetRange("7 hari terakhir", "2026-12-18"), { from: "2026-12-12", until: "2026-12-18" })
    assert.deepEqual(presetRange("30 hari terakhir", "2026-12-18"), { from: "2026-11-19", until: "2026-12-18" })
    assert.deepEqual(presetRange("Bulan ini", "2026-12-18"), { from: "2026-12-01", until: "2026-12-18" })
    assert.deepEqual(presetRange("Bulan lalu", "2026-12-18"), { from: "2026-11-01", until: "2026-11-30" })
    assert.deepEqual(presetRange("Bulan lalu", "2027-03-05"), { from: "2027-02-01", until: "2027-02-28" })
    assert.deepEqual(presetRange("7 hari terakhir", "2027-01-03"), { from: "2026-12-28", until: "2027-01-03" })
})

test("recipient labels say where the recipient came from", () => {
    assert.equal(candidateSourceLabel({ recipientSource: "salesman" }), "dari Sales")
    assert.equal(candidateSourceLabel({ recipientSource: "cashier" }), "dari Kasir (Sales kosong)")
    assert.equal(candidateSourceLabel({ recipientSource: "" }), "")
    assert.equal(recordSourceLabel({ recipientSource: "manual", recipientChangedByEmail: null }), "dipilih manual")
    assert.equal(recordSourceLabel({ recipientSource: "salesman", recipientChangedByEmail: "admin@example.com" }), "diubah admin")
    assert.equal(unlinkedReason({ salesman: "Sales Lama", cashier: "kasir1" }), 'Sales "Sales Lama" belum ditautkan ke karyawan')
    assert.equal(unlinkedReason({ salesman: " ", cashier: "kasir1" }), 'Kasir "kasir1" belum ditautkan ke karyawan')
})

test("the selection sums bases and rounds the bonus up", () => {
    assert.deepEqual(selectionTotals([{ base: 10_005 }, { base: 5_000 }], 0.1), { count: 2, base: 15_005, bonus: 1_501 })
    assert.deepEqual(selectionTotals([], 0.1), { count: 0, base: 0, bonus: 0 })
})

test("records filter by drug or invoice, and by employee", () => {
    const record = (id: number, employee: number, drugName: string, invoiceNumber: string) =>
        ({ id, employee: { id: employee, name: `K${employee}` }, drugName, invoiceNumber }) as EDSale
    const records = [record(1, 1, "Paracetamol", "PJ-001"), record(2, 2, "Amoxicillin", "PJ-002")]

    assert.deepEqual(filterRecords(records, { query: "para", employeeID: null }).map((r) => r.id), [1])
    assert.deepEqual(filterRecords(records, { query: "pj-002", employeeID: null }).map((r) => r.id), [2])
    assert.deepEqual(filterRecords(records, { query: "", employeeID: 1 }).map((r) => r.id), [1])
    assert.deepEqual(filterRecords(records, { query: "amox", employeeID: 1 }).map((r) => r.id), [])
})
