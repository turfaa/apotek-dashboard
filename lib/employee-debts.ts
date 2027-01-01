// Balances and labels for Kasbon Karyawan.

import type { EmployeeDebt, EmployeeDebtAssignment, EmployeeDebtJournal, EmployeeDebts } from "@/lib/api/salary"
import { addMonths, jakartaDay, jakartaMonth, monthLabel, timeLabel } from "@/lib/ed-sales"

// Whose a journal is: an employee's ID, ignored, or nobody's yet.
export type DebtChoice = number | "ignored" | null
export type DebtChooser = (journal: EmployeeDebtJournal) => DebtChoice

// Salaries are made for the month that just ended, in Jakarta.
export function defaultSalaryMonth(now: Date): string {
    return addMonths(jakartaMonth(now), -1)
}

export function savedChoice(journal: EmployeeDebtJournal): DebtChoice {
    return journal.ignored ? "ignored" : journal.employeeID
}

// The choice a journal is shown with until the admin changes it.
export function startingChoice(journal: EmployeeDebtJournal): DebtChoice {
    return savedChoice(journal) ?? journal.suggestedEmployeeID
}

// Why an employee's debt can't be deducted. "added": it already is.
export type DebtBlock = "added" | NonNullable<EmployeeDebt["blockedReason"]>

export interface DebtRow {
    employeeID: number
    carriedOver: number
    newDebt: number
    paid: number
    // carriedOver + newDebt - paid: the debt before this month's deduction.
    total: number
    salaryTotal: number
    deduction: EmployeeDebt["deduction"]
    snapshotID: number | null
    block: DebtBlock | null
    selectable: boolean
}

// The employees with a debt or a change in the month, with the choices on
// screen counted instead of the saved ones.
export function debtRows(debts: EmployeeDebts, choose: DebtChooser): DebtRow[] {
    const balances = new Map(
        debts.employees.map((e) => [e.employeeID, { ...e }]),
    )

    for (const journal of debts.journals) {
        const before = savedChoice(journal)
        const after = choose(journal)
        if (before === after) continue
        if (typeof before === "number") addJournal(balances.get(before), journal, debts.month, -1)
        if (typeof after === "number") addJournal(balances.get(after), journal, debts.month, 1)
    }

    return [...balances.values()].flatMap((b) => {
        if (!b.carriedOver && !b.newDebt && !b.paid && !b.deduction) return []
        const total = b.carriedOver + b.newDebt - b.paid
        const block = blockOf(b, total)
        return [{
            employeeID: b.employeeID,
            carriedOver: b.carriedOver,
            newDebt: b.newDebt,
            paid: b.paid,
            total,
            salaryTotal: b.salaryTotal,
            deduction: b.deduction,
            snapshotID: b.snapshotID,
            block,
            selectable: block === null && total >= 1,
        }]
    })
}

function addJournal(balance: EmployeeDebt | undefined, journal: EmployeeDebtJournal, month: string, sign: 1 | -1) {
    if (!balance) return
    const amount = journal.amount * sign
    if (jakartaMonth(journal.time) < month) {
        balance.carriedOver += journal.kind === "payment" ? -amount : amount
    } else if (journal.kind === "payment") {
        balance.paid += amount
    } else {
        balance.newDebt += amount
    }
}

function blockOf(employee: EmployeeDebt, total: number): DebtBlock | null {
    if (employee.deduction) return "added"
    // HRIS only knows the saved choices, so overpaid is worked out here.
    if (employee.blockedReason && employee.blockedReason !== "overpaid") return employee.blockedReason
    return total < 0 ? "overpaid" : null
}

// The choices that aren't saved yet.
export function pendingAssignments(debts: EmployeeDebts, choose: DebtChooser): EmployeeDebtAssignment[] {
    return debts.journals.flatMap((journal) => {
        const choice = choose(journal)
        if (choice === null || choice === savedChoice(journal)) return []
        return [{
            voucherNo: journal.voucherNo,
            employeeID: choice === "ignored" ? null : choice,
            ignored: choice === "ignored",
        }]
    })
}

// What is wrong with an amount to deduct, or null.
export function amountError(amount: number, total: number): string | null {
    if (amount <= 0) return "Isi lebih dari Rp 0."
    if (!Number.isInteger(amount)) return "Isi rupiah bulat, tanpa sen."
    if (amount > total) return "Tidak boleh lebih besar dari total utang."
    return null
}

// "1 Maret 2027 08.30", in Jakarta.
export function momentLabel(iso: string): string {
    return `${Number(jakartaDay(iso).slice(8))} ${monthLabel(jakartaMonth(iso))} ${timeLabel(iso)}`
}
