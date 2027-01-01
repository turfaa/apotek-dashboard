import assert from "node:assert/strict"
import { test } from "node:test"
import type { EmployeeDebt, EmployeeDebtJournal, EmployeeDebts } from "./api/salary"
import { amountError, debtRows, defaultSalaryMonth, pendingAssignments, savedChoice, startingChoice } from "./employee-debts"

const journal = (voucherNo: string, over: Partial<EmployeeDebtJournal> = {}): EmployeeDebtJournal => ({
    voucherNo, time: "2026-12-08T14:46:09+07:00", description: "", username: "kasir", kind: "debt", amount: 500_000,
    employeeID: null, suggestedEmployeeID: null, ignored: false, ...over,
})
const employee = (employeeID: number, over: Partial<EmployeeDebt> = {}): EmployeeDebt => ({
    employeeID, carriedOver: 0, newDebt: 0, paid: 0, debt: 0, salaryTotal: 1_000_000, deduction: null, blockedReason: null, snapshotID: null, ...over,
})
const debts = (journals: EmployeeDebtJournal[], employees: EmployeeDebt[], month = "2026-12"): EmployeeDebts => ({
    month, startMonth: "2026-12", fetchedAt: "2027-01-01T08:30:00+07:00", journals, employees, accountDifference: 0,
})

test("defaultSalaryMonth is last month in Jakarta, on month ends too", () => {
    assert.equal(defaultSalaryMonth(new Date("2027-03-31T10:00:00+07:00")), "2027-02")
    assert.equal(defaultSalaryMonth(new Date("2027-01-01T10:00:00+07:00")), "2026-12")
    // Still the last day of the month in UTC.
    assert.equal(defaultSalaryMonth(new Date("2027-01-31T17:30:00Z")), "2027-01")
})

test("a journal starts with its saved choice, then the suggestion", () => {
    assert.equal(startingChoice(journal("A", { suggestedEmployeeID: 1 })), 1)
    assert.equal(startingChoice(journal("A", { employeeID: 2, suggestedEmployeeID: 1 })), 2)
    assert.equal(startingChoice(journal("A", { ignored: true, suggestedEmployeeID: 1 })), "ignored")
    assert.equal(startingChoice(journal("A")), null)
    assert.equal(savedChoice(journal("A", { suggestedEmployeeID: 1 })), null)
})

test("unsaved choices count on screen", () => {
    const data = debts(
        [
            journal("K1", { suggestedEmployeeID: 1 }),
            journal("K0", { time: "2026-12-30T10:00:00+07:00", amount: 200_000 }),
            journal("P1", { kind: "payment", amount: 50_000, time: "2027-01-02T10:00:00+07:00" }),
        ],
        [employee(1), employee(2)],
        "2027-01",
    )
    const choice: Record<string, number | "ignored" | null> = { K1: 1, K0: null, P1: 1 }
    const [row, ...rest] = debtRows(data, (j) => choice[j.voucherNo])
    assert.equal(rest.length, 0)
    assert.deepEqual(
        [row.employeeID, row.carriedOver, row.newDebt, row.paid, row.total],
        [1, 500_000, 0, 50_000, 450_000],
    )
})

test("changing a saved match moves the debt", () => {
    const data = debts([journal("K1", { employeeID: 1 })], [employee(1, { newDebt: 500_000, debt: 500_000 }), employee(2)])
    assert.deepEqual(debtRows(data, () => 2).map((r) => [r.employeeID, r.total]), [[2, 500_000]])
    assert.deepEqual(debtRows(data, () => "ignored"), [])
    assert.deepEqual(debtRows(data, savedChoice).map((r) => [r.employeeID, r.total]), [[1, 500_000]])
})

test("a day is its month in Jakarta", () => {
    // 31 December, 18:00 UTC.
    const data = debts([journal("K1", { time: "2026-12-31T18:00:00Z" })], [employee(1)], "2027-01")
    assert.equal(debtRows(data, () => 1)[0].newDebt, 500_000)
})

test("rows say what stops a deduction", () => {
    const owing = { newDebt: 300_000, debt: 300_000 }
    const rows = debtRows(debts([], [
        employee(1, owing),
        employee(2, { ...owing, blockedReason: "snapshot", snapshotID: 9 }),
        employee(3, { ...owing, blockedReason: "manual_component" }),
        employee(4, { paid: 50_000, debt: -50_000, blockedReason: "overpaid" }),
        // The snapshot made after deducting doesn't hide the deduction.
        employee(5, { newDebt: 300_000, debt: 100_000, deduction: { componentID: 7, amount: 200_000 }, blockedReason: "snapshot", snapshotID: 9 }),
        employee(6, { newDebt: 300_000, paid: 300_000 }),
        employee(7),
    ]), savedChoice)
    assert.deepEqual(rows.map((r) => [r.employeeID, r.block, r.selectable, r.total]), [
        [1, null, true, 300_000],
        [2, "snapshot", false, 300_000],
        [3, "manual_component", false, 300_000],
        [4, "overpaid", false, -50_000],
        [5, "added", false, 300_000],
        [6, null, false, 0],
    ])
})

test("matching a payment can overpay, and a kasbon can undo it", () => {
    const paid = debts([journal("P1", { kind: "payment", amount: 50_000 })], [employee(1)])
    assert.equal(debtRows(paid, () => 1)[0].block, "overpaid")
    const over = debts([journal("K1")], [employee(1, { paid: 50_000, debt: -50_000, blockedReason: "overpaid" })])
    assert.equal(debtRows(over, () => 1)[0].block, null)
})

test("only changed choices are saved", () => {
    const data = debts([
        journal("A", { suggestedEmployeeID: 1 }),
        journal("B", { employeeID: 2 }),
        journal("C"),
        journal("D"),
        journal("E", { employeeID: 2 }),
    ], [])
    const choices: Record<string, number | "ignored" | null> = { A: 1, B: 2, C: null, D: "ignored", E: 1 }
    assert.deepEqual(pendingAssignments(data, (j) => choices[j.voucherNo]), [
        { voucherNo: "A", employeeID: 1, ignored: false },
        { voucherNo: "D", employeeID: null, ignored: true },
        { voucherNo: "E", employeeID: 1, ignored: false },
    ])
})

test("amountError allows whole rupiah up to the debt", () => {
    assert.equal(amountError(1, 500), null)
    assert.equal(amountError(500, 500), null)
    for (const bad of [0, -1, 1.5, 501]) assert.ok(amountError(bad, 500), String(bad))
})
