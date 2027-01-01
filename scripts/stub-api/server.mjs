#!/usr/bin/env node
// Stub of the VMEDIS and HRIS backends for local builds and UI testing.
//
// Serves fake but well-formed data so `next build` can prerender pages and
// the app can be clicked through without access to the real backends.
//
//   npm run stub-api                 # listens on http://127.0.0.1:4010
//   VMEDIS_PROXY_URL=http://127.0.0.1:4010/vmedis/api \
//   HRIS_PROXY_URL=http://127.0.0.1:4010/hris/api \
//   MCP_INTERNAL_URL=http://127.0.0.1:4010/mcp MCP_INTERNAL_SECRET=stub npm run build
//
// Unknown routes return 404 and are logged, so missing fixtures are easy to
// spot. Writes (POST/PUT/PATCH/DELETE) are accepted and echoed back; nothing
// is persisted.

import { createServer } from "node:http"
import { crc32 } from "node:zlib"

const PORT = Number(process.env.STUB_API_PORT ?? 4010)

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const now = new Date()
const iso = (d) => d.toISOString()
const ymd = (d) => d.toLocaleDateString("en-CA")
const daysAgo = (n) => new Date(now.getTime() - n * 24 * 60 * 60 * 1000)
const currentMonth = ymd(now).slice(0, 7)

// Handlers return JSON by default; wrap HTML endpoints with html(), and any
// other response (a status, headers or a binary body) with raw().
const html = (body) => ({ [HTML]: `<!doctype html><html><body>${body}</body></html>` })
const HTML = Symbol("html")
const raw = (status, headers, body) => ({ [RAW]: { status, headers, body } })
const RAW = Symbol("raw")

const table = (header, rows) => ({
    header,
    rows: rows.map((columns, i) => ({ id: String(i + 1), columns })),
})

const drugsV1 = [
    {
        vmedisCode: "PCT500",
        name: "Paracetamol 500 mg",
        manufacturer: "Kimia Farma",
        supplier: "PT Sumber Sehat",
        minimumStock: "10 Strip",
        units: [
            { unit: "Box", unitOrder: 1, priceOne: 50000, priceTwo: 48000, priceThree: 46000 },
            { unit: "Strip", unitOrder: 2, parentUnit: "Box", conversionToParentUnit: 10, priceOne: 5500, priceTwo: 5200, priceThree: 5000 },
        ],
        stocks: ["3 Box", "4 Strip"],
    },
    {
        vmedisCode: "AMX500",
        name: "Amoxicillin 500 mg",
        manufacturer: "Indofarma",
        supplier: "PT Medika Jaya",
        minimumStock: "5 Strip",
        units: [
            { unit: "Strip", unitOrder: 1, priceOne: 8000, priceTwo: 7500, priceThree: 7000 },
        ],
        stocks: ["12 Strip"],
    },
    {
        // No supplier, so its recommendation has no fromSupplier.
        vmedisCode: "MNY60",
        name: "Minyak Kayu Putih 60 ml",
        manufacturer: "Cap Lang",
        supplier: "",
        minimumStock: "2 Botol",
        units: [
            { unit: "Botol", unitOrder: 1, priceOne: 25000, priceTwo: 24000, priceThree: 23000 },
        ],
        stocks: ["1 Botol"],
    },
]

// Stub users: the role is the email's local part (admin@, staff@,
// reseller@); any other email is a guest, like a new account on the real
// backend. Mint test sessions with these emails.
const roleOfEmail = (email) => {
    const local = String(email ?? "").split("@")[0]
    return ["admin", "staff", "reseller"].includes(local) ? local : "guest"
}

const unitPrices = (d, key) => d.units.map((u) =>
    `${rupiah(u[key])} / ${u.unit}` + (u.parentUnit ? ` (${u.conversionToParentUnit} ${u.parentUnit})` : ""))

// Like drug/handler_v2.go: the backend decides which sections each role gets.
const drugsV2 = (role) => drugsV1.map((d) => {
    const staff = role === "admin" || role === "staff"
    const sections = [{ title: "Harga Normal", rows: unitPrices(d, "priceOne") }]
    if (staff || role === "reseller") sections.push({ title: "Harga Diskon", rows: unitPrices(d, "priceTwo") })
    if (staff) sections.push({ title: "Harga Resep", rows: unitPrices(d, "priceThree") })
    sections.push({ title: "Sisa Stok", rows: d.stocks.length ? [d.stocks.join(" ")] : ["Stok habis"] })
    if (staff) {
        sections.push({ title: "Stok Minimum", rows: [d.minimumStock] })
        sections.push({ title: "Kode Obat Vmedis", rows: [d.vmedisCode] })
    }
    return { vmedisCode: d.vmedisCode, name: d.name, sections }
})

// Only on Daftar Harga, so the other pages' fixtures stay as they were.
const outOfStockDrug = {
    vmedisCode: "OBH100",
    name: "Obat Batuk Hitam 100 ml",
    minimumStock: "3 Botol",
    units: [{ unit: "Botol", unitOrder: 1, priceOne: 15000, priceTwo: 14000, priceThree: 13500 }],
    stocks: [],
}
const priceListDrugs = [...drugsV1, outOfStockDrug]

// Like GET /v2/drugs?format=columns in drug/handler_v2.go: the backend
// decides which price columns and details each role gets.
const drugColumns = (role) => {
    const staff = role === "admin" || role === "staff"
    const columns = [["Harga Normal", "priceOne"]]
    if (staff || role === "reseller") columns.push(["Harga Diskon", "priceTwo"])
    if (staff) columns.push(["Harga Resep", "priceThree"])
    return {
        priceColumns: columns.map(([title]) => title),
        drugs: priceListDrugs.map((d) => ({
            vmedisCode: d.vmedisCode,
            name: d.name,
            prices: d.units.map((u) => ({
                unit: u.unit,
                unitDetail: u.parentUnit ? `isi ${u.conversionToParentUnit} ${u.parentUnit}` : "",
                values: columns.map(([, key]) => rupiah(u[key])),
            })),
            stock: d.stocks.length ? { text: d.stocks.join(" "), tone: "normal" } : { text: "Stok habis", tone: "danger" },
            details: staff ? [{ label: "Stok Minimum", value: d.minimumStock }, { label: "Kode Obat Vmedis", value: d.vmedisCode }] : [],
        })),
    }
}

const employees = [
    { id: 1, name: "Andi", shiftFee: "75000", showInAttendances: true, isActive: true },
    { id: 2, name: "Budi", shiftFee: "70000", showInAttendances: true, isActive: true },
    { id: 3, name: "Citra", shiftFee: "80000", showInAttendances: false, isActive: true },
    { id: 4, name: "Dewi", shiftFee: "72000", showInAttendances: true, isActive: false },
].map((e) => ({ ...e, email: null, vmedisSalesmanName: null, vmedisCashierUsername: null, createdAt: iso(daysAgo(365)), updatedAt: iso(daysAgo(30)) }))
// Vmedis accounts of the employees, for Penjualan Barang ED.
Object.assign(employees[0], { email: "andi@example.com", vmedisSalesmanName: "Andi Sales", vmedisCashierUsername: "kasir.andi" })
Object.assign(employees[1], { vmedisCashierUsername: "kasir.budi" })

// Like apotek-hris: a blank email is removed, a missing one is kept, and an
// invalid one is refused. A blank Vmedis name unlinks, a missing one is kept, and
// one name belongs to one employee at most.
function updateEmployee(m, body) {
    const employee = employees.find((e) => e.id === Number(m[1]))
    if (!employee || !body?.name) return raw(400, {}, { error: "invalid request" })
    const email = body.email === undefined || body.email === null ? employee.email : String(body.email).trim() || null
    if (email !== null && (email.length > 100 || !/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(email))) {
        return raw(400, {}, { message: "alamat email tidak valid" })
    }
    const links = {}
    for (const field of ["vmedisSalesmanName", "vmedisCashierUsername"]) {
        if (body[field] === undefined || body[field] === null) continue
        const value = String(body[field]).trim()
        const taken = value !== "" && employees.some(
            (e) => e.id !== employee.id && (e[field] ?? "").toLowerCase() === value.toLowerCase(),
        )
        if (taken) return raw(409, {}, { error: "nama Sales atau username Kasir Vmedis ini sudah dipakai karyawan lain" })
        links[field] = value === "" ? null : value
    }
    Object.assign(employee, {
        name: body.name,
        email,
        shiftFee: String(body.shiftFee ?? employee.shiftFee),
        showInAttendances: body.showInAttendances ?? employee.showInAttendances,
        isActive: body.isActive ?? employee.isActive,
        ...links,
        updatedAt: iso(now),
    })
    return employee
}

const attendanceTypes = [
    { id: 1, name: "Masuk", payableType: "working", hasQuota: false },
    { id: 2, name: "Cuti", payableType: "benefit", hasQuota: true },
    { id: 3, name: "Libur", payableType: "none", hasQuota: false },
]

const workTypes = [
    { id: 1, name: "Racik obat", outcomeUnit: "racikan", multiplier: "1", notes: "" },
    { id: 2, name: "Konsultasi", outcomeUnit: "pasien", multiplier: "1.5", notes: "" },
    // No unit, and no work logged with it.
    { id: 3, name: "Antar obat", outcomeUnit: "", multiplier: "0.5", notes: "" },
]

// Work logs, kept in memory: saving and deleting in the UI shows until the
// stub restarts. Recent days are for clicking through; January 2025 is fixed,
// for the browser tests.
let nextWorkID = 100
const workLog = (employeeID, patientName, createdAt, units) => ({
    id: nextWorkID++,
    employee: employees.find((e) => e.id === employeeID),
    patientName,
    units: units.map(([workTypeID, workOutcome]) => {
        const workType = workTypes.find((t) => t.id === workTypeID)
        return { id: nextWorkID++, workType, workOutcome, workMultiplier: workType.multiplier }
    }),
    createdAt: iso(createdAt),
})
const workLogs = [
    workLog(1, "Pasien 1", now, [[1, "2"]]),
    workLog(2, "Pasien 2", daysAgo(1), [[2, "1"], [1, "3"]]),
    workLog(3, "Pasien 3", daysAgo(2), [[1, "1"], [1, "4"]]),
    workLog(1, "Pasien Pagi", new Date("2025-01-14T01:12:00Z"), [[1, "12"], [1, "15"]]),
    workLog(2, "Pasien Siang", new Date("2025-01-14T06:30:00Z"), [[2, "7"]]),
    // 00.30 on the 15th in Jakarta.
    workLog(1, "Pasien Malam", new Date("2025-01-14T17:30:00Z"), [[2, "9"], [1, "10"]]),
]

const jakartaDate = (d) => new Date(d).toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" })

function listWorkLogs(_m, _b, q) {
    const from = q.get("from") ?? jakartaDate(now)
    const to = q.get("to") ?? from
    return workLogs.filter((l) => jakartaDate(l.createdAt) >= from && jakartaDate(l.createdAt) <= to)
}

// Like apotek-hris: every field is needed, and a patient's name is at most
// 100 characters.
function createWorkLog(_m, body) {
    const units = body?.units ?? []
    if (!body?.employeeID || !body.patientName || units.length === 0 || units.some((u) => !u.workTypeID || !u.workOutcome)) {
        return raw(400, {}, { message: "invalid request" })
    }
    if ([...body.patientName].length > 100) return raw(400, {}, { message: "invalid request" })
    const log = workLog(body.employeeID, body.patientName, new Date(), units.map((u) => [u.workTypeID, u.workOutcome]))
    workLogs.push(log)
    return log
}

function deleteWorkLog(m, _b, _q, headers) {
    const i = workLogs.findIndex((l) => l.id === Number(m[1]))
    if (i < 0 || !headers["x-employee-id"]) return raw(400, {}, { message: "invalid request" })
    workLogs.splice(i, 1)
    return { message: "ok" }
}

function attendancesForMonth(month) {
    const [y, m] = month.split("-").map(Number)
    const daysInMonth = new Date(y, m, 0).getDate()
    const dailyAttendances = []
    for (let day = 1; day <= Math.min(daysInMonth, 5); day++) {
        const date = `${month}-${String(day).padStart(2, "0")}`
        dailyAttendances.push({
            date,
            attendances: employees.slice(0, 2).map((e, i) => ({
                id: day * 10 + i,
                employeeID: e.id,
                date,
                type: attendanceTypes[(day + i) % 2],
                overtimeHours: 0,
                createdAt: iso(now),
                updatedAt: iso(now),
                lastOperatorEmployeeID: 1,
            })),
        })
    }
    return {
        dailyAttendances,
        employeeSummaries: employees.map((e) => ({
            employeeID: e.id,
            workingDays: 3,
            daysByBenefit: { Cuti: 2 },
            overtimeHours: 0,
        })),
    }
}

const salaryComponents = [
    { description: "Gaji pokok", multiplier: "1", amount: "3000000", total: "3000000" },
    { description: "Shift", multiplier: "20", amount: "75000", total: "1500000" },
    { description: "Utang Kasbon", multiplier: "1", amount: "-150000", total: "-150000" },
    { description: "Utang HP", multiplier: "1", amount: "-50000", total: "-50000" },
]

function salary(employeeID, month) {
    // January 2025 has a Penjualan Barang ED bonus, and November 2024 converted
    // leave, for the browser tests.
    const components = month === "2025-01"
        ? [...salaryComponents.slice(0, 2), { description: "Bonus penjualan ED", multiplier: "0.1", amount: "300000", total: "30000" }, ...salaryComponents.slice(2)]
        : month === "2024-11"
            ? [...salaryComponents.slice(0, 2), { description: "Cuti diuangkan", multiplier: "4", amount: "75000", total: "300000" }, ...salaryComponents.slice(2)]
            : salaryComponents
    return {
        components,
        totalWithoutDebt: "4500000",
        total: "4300000",
        extraInfos: [{ id: 1, employeeID, month, title: "Catatan", description: "Data stub", createdAt: iso(now) }],
    }
}

// Kasbon Karyawan, tracked from December 2026. February 2027 has none, Vmedis
// can't be read in March, and in April every deduction finds a changed debt.
// Like the other writes, a save answers with its result but isn't kept.
const debtJournals = [
    { voucherNo: "JRLM2612080002", time: "2026-12-08T14:46:09+07:00", description: "kasbon andi", username: "kasir.budi", kind: "debt", amount: 500000, employeeID: null, suggestedEmployeeID: 1, ignored: false },
    { voucherNo: "JRLM2612100001", time: "2026-12-10T09:12:00+07:00", description: "Kasbon Budi", username: "kasir.budi", kind: "debt", amount: 300000, employeeID: 2, suggestedEmployeeID: 2, ignored: false },
    { voucherNo: "JRLM2612150004", time: "2026-12-15T19:30:00+07:00", description: "kasbon", username: "kasir.andi", kind: "debt", amount: 150000, employeeID: null, suggestedEmployeeID: null, ignored: false },
    { voucherNo: "JRLM2612200001", time: "2026-12-20T10:00:00+07:00", description: "Kasbon Citra", username: "kasir.andi", kind: "debt", amount: 200000, employeeID: 3, suggestedEmployeeID: 3, ignored: false },
    { voucherNo: "JRLM2612280003", time: "2026-12-28T16:05:00+07:00", description: "bayar kasbon budi tunai", username: "kasir.andi", kind: "payment", amount: 50000, employeeID: null, suggestedEmployeeID: 2, ignored: false },
    { voucherNo: "JRLM2612290001", time: "2026-12-29T16:05:00+07:00", description: "bayar lebih dewi", username: "kasir.andi", kind: "payment", amount: 25000, employeeID: 4, suggestedEmployeeID: null, ignored: false },
]

function employeeDebts(month, { assignments = [], deductions = [] } = {}) {
    const journals = month === "2027-02" ? [] : debtJournals.map((j) => {
        const saved = assignments.find((a) => a.voucherNo === j.voucherNo)
        return saved ? { ...j, employeeID: saved.employeeID, ignored: saved.ignored } : j
    })
    return {
        month,
        startMonth: "2026-12",
        fetchedAt: iso(new Date()),
        journals: journals.map((j) => ({ ...j, amount: String(j.amount) })),
        employees: employees.map((e) => {
            const sum = (kind) => journals.filter((j) => j.employeeID === e.id && j.kind === kind).reduce((n, j) => n + j.amount, 0)
            const deducted = Number(deductions.find((d) => d.employeeID === e.id)?.amount ?? 0)
            const owed = sum("debt") - sum("payment")
            const snapshot = e.id === 3
            return {
                employeeID: e.id, carriedOver: "0", newDebt: String(sum("debt")), paid: String(sum("payment")), debt: String(owed - deducted),
                salaryTotal: e.id === 2 ? "200000" : "4300000",
                deduction: deducted ? { componentID: 2, amount: String(deducted) } : null,
                blockedReason: snapshot ? "snapshot" : owed < 0 ? "overpaid" : null,
                snapshotID: snapshot ? 3 : null,
            }
        }),
        accountDifference: month === "2027-02" ? "75000" : "0",
    }
}

function employeeDebtsRoute(m, body) {
    const month = m[1]
    if (month < "2026-12") return raw(400, {}, { message: "kasbon dihitung mulai 2026-12" })
    if (month === "2027-03") return raw(502, {}, { message: "jurnal Piutang Pegawai tidak bisa diambil dari Vmedis" })
    if (month === "2027-04" && body?.deductions?.length) {
        const changes = body.deductions.map((d) => ({ employeeID: d.employeeID, expectedDebt: d.expectedDebt, debt: String(Number(d.expectedDebt) - 100000) }))
        return raw(409, {}, { message: "utang berubah", changes })
    }
    return employeeDebts(month, body ?? {})
}

const salarySnapshots = [1, 2, 3].map((id) => ({
    id,
    employeeID: id,
    month: currentMonth,
    salary: salary(id, currentMonth),
    createdAt: iso(daysAgo(id)),
}))

// Vmedis journal postings of the snapshots, by snapshot id: snapshot 1 is
// unposted, 2 is posted, 3 is partly posted (an utang failed). POST posts
// snapshot 1 (an utang named "gagal" fails) and retries 3's failed entry.
const journalEntries = {
    1: {},
    2: {
        salary: { status: "posted", voucherNo: "JRLM2610310001", error: null, postedAt: iso(daysAgo(1)) },
        "debt-2": { status: "posted", voucherNo: "JRLM2610310002", error: null, postedAt: iso(daysAgo(1)) },
    },
    3: {
        salary: { status: "posted", voucherNo: "JRLM2610310003", error: null, postedAt: iso(daysAgo(1)) },
        "debt-2": { status: "posted", voucherNo: "JRLM2610310004", error: null, postedAt: iso(daysAgo(1)) },
        "debt-3": { status: "failed", voucherNo: null, error: "vmedis-proxy responded 502: vmedis rejected the request: sesi habis", postedAt: null },
    },
}
let nextVoucher = 5

function journalStatusOf(entries) {
    const statuses = Object.values(entries).map((e) => e.status)
    if (!statuses.some((s) => s === "posted" || s === "pending")) return "none"
    return statuses.every((s) => s === "posted") ? "posted" : "partial"
}

function lastDayOf(month) {
    const [y, m] = month.split("-").map(Number)
    return ymd(new Date(y, m, 0))
}

function snapshotJournal(snapshot) {
    const entries = journalEntries[snapshot.id] ?? {}
    const status = journalStatusOf(entries)
    const name = employees.find((e) => e.id === snapshot.employeeID)?.name ?? `Karyawan #${snapshot.employeeID}`
    const ref = `(Snapshot #${snapshot.id}, diposting oleh Admin Stub)`
    const lines = [{
        kind: "salary", componentIndex: null, componentDescription: null,
        description: `Gaji ${name} ${snapshot.month} ${ref}`,
        creditAccount: "111004", debitAccount: "610002", amount: snapshot.salary.totalWithoutDebt,
        postable: true, warning: null, entry: entries.salary ?? null,
    }]
    snapshot.salary.components.forEach((c, i) => {
        if (!c.description.toLowerCase().includes("utang")) return
        lines.push({
            kind: "debt", componentIndex: i, componentDescription: c.description,
            description: `Pelunasan ${c.description} - ${name} ${snapshot.month} ${ref}`,
            creditAccount: "171001", debitAccount: "111004", amount: String(Math.abs(Number(c.total))),
            postable: Number(c.total) < 0, warning: null, entry: entries[`debt-${i}`] ?? null,
        })
    })
    const posted = Object.values(entries).filter((e) => e.status === "posted")
    return {
        snapshotID: snapshot.id,
        status,
        postedBy: posted.length ? "admin@example.com" : null,
        postedByName: posted.length ? "Admin Stub" : null,
        postedAt: posted[0]?.postedAt ?? null,
        journalDate: lastDayOf(snapshot.month),
        snapshotCreatedAt: snapshot.createdAt,
        canPost: status === "none" || Object.values(entries).some((e) => e.status !== "posted"),
        blockedReason: null,
        otherPostedSnapshotID: null,
        lines,
    }
}

function getSnapshotJournal(m) {
    const snapshot = salarySnapshots.find((s) => s.id === Number(m[1]))
    return snapshot ? snapshotJournal(snapshot) : raw(404, {}, { message: "snapshot not found" })
}

function postSnapshotJournal(m, body) {
    const snapshot = salarySnapshots.find((s) => s.id === Number(m[1]))
    if (!snapshot) return raw(404, {}, { message: "snapshot not found" })

    const entries = (journalEntries[snapshot.id] ??= {})
    const post = () => ({ status: "posted", voucherNo: `JRLM261031${String(nextVoucher++).padStart(4, "0")}`, error: null, postedAt: iso(new Date()) })

    if (journalStatusOf(entries) === "none") {
        for (const key of Object.keys(entries)) delete entries[key]
        entries.salary = post()
        for (const i of body?.debtComponentIndexes ?? []) {
            const c = snapshot.salary.components[i]
            entries[`debt-${i}`] = c?.description.toLowerCase().includes("gagal")
                ? { status: "failed", voucherNo: null, error: "vmedis rejected the request", postedAt: null }
                : post()
        }
    } else {
        for (const [key, e] of Object.entries(entries)) if (e.status !== "posted") entries[key] = post()
    }
    return snapshotJournal(snapshot)
}

function deleteSnapshot(m) {
    const id = Number(m[1])
    if (journalStatusOf(journalEntries[id] ?? {}) !== "none") {
        return raw(409, {}, { message: "snapshot sudah diposting ke jurnal Vmedis dan tidak bisa dihapus; perbaiki jurnalnya di Vmedis" })
    }
    return { message: "successfully deleted the snapshot" }
}

const withJournalStatus = (s) => ({ ...s, journalStatus: journalStatusOf(journalEntries[s.id] ?? {}) })

const rejectedDrugs = [1, 2].map((id) => ({
    id,
    createdAt: iso(daysAgo(id)),
    updatedAt: iso(daysAgo(id)),
    drugName: `Obat ditolak ${id}`,
    resolution: id === 1 ? "UNRESOLVED" : "ORDERED",
    resolutionNotes: "",
    createdBy: "staff@example.com",
}))

// As rejecteddrug/handler.go sends them: labels, not codes.
const resolutionLabels = {
    UNRESOLVED: "Belum Diselesaikan",
    ORDERED: "Sudah Dipesan",
    STOCKED: "Sudah Distok",
    SUBSTITUTED: "Diganti Obat Lain",
    WILL_NOT_STOCK: "Tidak Akan Distok",
}
const stubDateTime = (s) =>
    new Date(s).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })

const rejectedDrugForm = (d) => ({
    title: d ? "Ubah obat ditolak" : "Tambah obat ditolak",
    fields: [{ id: "drugName", label: "Nama obat", type: "TEXT", value: d?.drugName, required: true }],
})

// Today's cumulative sales, pulled hourly from 05:00 to 21:00.
// The chart plots the change between pulls, so the hourly amounts vary to give
// it a realistic shape: a morning rush, a lunch dip and an afternoon peak.
const hourlySales = [
    // [hour, sales in the hour (Rp), number of sales in the hour]
    // Before opening and after closing: the chart leaves these out.
    [5, 0, 0],
    [6, 0, 0],
    [7, 185000, 4],
    [8, 420000, 9],
    [9, 610000, 13],
    [10, 680000, 14],
    [11, 530000, 11],
    [12, 390000, 8],
    // The same as the hour before, so the chart must still show both.
    [13, 390000, 8],
    [14, 560000, 12],
    [15, 720000, 15],
    [16, 640000, 13],
    [17, 300000, 6],
    // A quiet hour, which the chart keeps as 0.
    [18, 0, 0],
    [19, 170000, 4],
    [20, 0, 0],
    [21, 0, 0],
]

// Returns made per hour, cumulative like sales: one at 10.00 and one at
// 18.00, a quiet hour, so its net bar is below zero.
const hourlyReturns = { 10: 45000, 18: 20000 }
// The first date whose returns are copied, as the backend's sale_returns.since.
const returnsSince = "2026-01-01"

// Like the backend: history is cumulative within each day, pulled hourly, and
// dailyHistory has one entry per day with the day's totals. Days differ a
// little so a multi-day chart isn't flat. Returns are null before
// returnsSince.
const salesStatistics = (_m, _b, q) => {
    const from = q.get("from") ?? ymd(now)
    const to = q.get("to") ?? from
    const history = []
    const dailyHistory = []
    const day = new Date(`${from}T00:00:00`)
    for (let i = 0; ymd(day) <= to && i < 62; i++, day.setDate(day.getDate() + 1)) {
        const factor = 1 + (i % 3) / 10
        let totalSales = 0
        let numberOfSales = 0
        const covered = ymd(day) >= returnsSince
        let totalReturns = covered ? 0 : null
        let numberOfReturns = covered ? 0 : null
        for (const [hour, sales, count] of hourlySales) {
            totalSales += Math.round(sales * factor)
            numberOfSales += Math.round(count * factor)
            if (covered && hourlyReturns[hour]) {
                totalReturns += hourlyReturns[hour]
                numberOfReturns += 1
            }
            const pulledAt = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour)
            history.push({ pulledAt: iso(pulledAt), totalSales, numberOfSales, totalReturns, numberOfReturns })
        }
        dailyHistory.push(history[history.length - 1])
    }
    return { history, dailyHistory }
}

const stockChange = { batchCode: "B001", initialQuantity: 10, realQuantity: 9 }
const stockOpname = {
    drugCode: "PCT500",
    drugName: "Paracetamol 500 mg",
    unit: "Strip",
    changes: [stockChange],
    quantityDifference: -1,
    hppDifference: -4500,
    salePriceDifference: -5500,
}

const suppliers = [
    {
        vmedisId: 1, code: "SS", name: "PT Sumber Sehat", address: "Jl. Merdeka 1", city: "Bandung",
        phone: "022-123", mobilePhone: "0812", bankAccountNumber: "123", taxNumber: "01.234",
        active: true, leadTimeDays: 2, rating: 4, updatedAt: iso(daysAgo(3)),
    },
    {
        // No address, to show the "Alamat supplier kosong" warning.
        vmedisId: 2, code: "MJ", name: "PT Medika Jaya", address: "", city: "",
        phone: "", mobilePhone: "", bankAccountNumber: "", taxNumber: "",
        active: true, leadTimeDays: 3, rating: 3, updatedAt: iso(daysAgo(3)),
    },
]

// Purchase order letters (surat pesanan). Kept in memory, so SPs created
// while clicking through show up in Riwayat until the stub restarts.
const purchaseOrderOptions = {
    templates: [
        { id: "reguler", name: "Surat Pesanan Reguler", description: "Untuk obat bebas, bebas terbatas, keras dan alat kesehatan.", itemFields: "basic", signatureMode: "optional" },
        { id: "prekursor", name: "Surat Pesanan Prekursor Farmasi", description: "Untuk obat mengandung prekursor farmasi. Dibuat terpisah dari obat lain.", itemFields: "controlled", signatureMode: "wet" },
        { id: "oot", name: "Surat Pesanan Obat-Obat Tertentu", description: "Untuk Obat-Obat Tertentu yang sering disalahgunakan. Dibuat terpisah dari obat lain.", itemFields: "controlled", signatureMode: "wet" },
    ],
    signer: { name: "Nama Apoteker", licenseNumber: "SIPA-0000" },
    vmedisSupplierPageUrl: "https://aulia.vmedis.com/apt-data-supplier-v2",
    vmedisDrugPageUrl: "https://aulia.vmedis.com/apt-obat-batch-v2",
}
const templateNumberCodes = { reguler: "REG", prekursor: "PRE", oot: "OOT" }
const romanMonths = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"]
const purchaseOrders = []

// What Vmedis has on each drug for the Prekursor/OOT fields. AMX500 starts
// incomplete, and "Muat ulang dari Vmedis" fills it, as if it was filled in
// Vmedis meanwhile. PCT500's golongan is another class, to show the warning.
const drugVmedisDetails = {
    PCT500: { golongan: "Obat Bebas", activeIngredient: "Paracetamol", dosageFormStrength: "Tablet 500 mg" },
    AMX500: { golongan: "", activeIngredient: null, dosageFormStrength: null },
    MNY60: { golongan: "DEPAN", activeIngredient: "Oleum Cajuputi", dosageFormStrength: "Cairan 60 ml" },
}
const drugVmedisDetailsInVmedis = {
    ...drugVmedisDetails,
    AMX500: { golongan: "Obat-Obatan Tertentu", activeIngredient: "Amoksisilin", dosageFormStrength: "Kapsul 500 mg" },
}
const golonganClasses = { prekursor: "prekursor", "obat-obatan tertentu": "oot", "obat bebas": "other", "obat keras": "other" }

function itemDetails(templateId, codes) {
    const template = purchaseOrderOptions.templates.find((t) => t.id === templateId)
    if (!template) return raw(400, {}, { error: `template "${templateId}" tidak dikenal` })

    return {
        items: [...new Set(codes.map((c) => c.trim()).filter(Boolean))].map((code) => {
            const drug = drugsV1.find((d) => d.vmedisCode === code)
            const details = drugVmedisDetails[code]
            const cls = details && golonganClasses[details.golongan.toLowerCase()]
            return {
                drugVmedisCode: code,
                found: !!drug,
                activeIngredient: details?.activeIngredient ?? null,
                dosageFormStrength: details?.dosageFormStrength ?? null,
                units: (drug?.units ?? []).map((u) => ({ unit: u.unit, parentUnit: u.parentUnit ?? "", conversionToParentUnit: u.conversionToParentUnit ?? 0 })),
                vmedisGolongan: details?.golongan || null,
                classMatches: template.itemFields === "controlled" && cls ? cls === templateId : null,
                missingInVmedis: [
                    ...(details?.activeIngredient ? [] : ["activeIngredient"]),
                    ...(details?.dosageFormStrength ? [] : ["dosageFormStrength"]),
                ],
            }
        }),
    }
}

function refreshItemDetails(body) {
    for (const code of body?.codes ?? []) {
        if (drugVmedisDetailsInVmedis[code]) drugVmedisDetails[code] = drugVmedisDetailsInVmedis[code]
    }
    return itemDetails(body?.templateId, body?.codes ?? [])
}

const terbilangDigits = ["nol", "satu", "dua", "tiga", "empat", "lima", "enam", "tujuh", "delapan", "sembilan", "sepuluh", "sebelas"]
// Enough of terbilang for the stub: up to 999.
function stubTerbilang(n) {
    const words = []
    const hundreds = Math.floor(n / 100)
    if (hundreds) words.push(hundreds === 1 ? "seratus" : `${terbilangDigits[hundreds]} ratus`)
    n %= 100
    if (n && n < 12) words.push(terbilangDigits[n])
    else if (n && n < 20) words.push(`${terbilangDigits[n - 10]} belas`)
    else if (n) words.push(`${terbilangDigits[Math.floor(n / 10)]} puluh`, ...(n % 10 ? [terbilangDigits[n % 10]] : []))
    return words.join(" ") || "nol"
}

function cancelPurchaseOrder(m, body) {
    const po = purchaseOrders.find((p) => p.id === Number(m[1]))
    if (!po) return raw(404, {}, { error: "purchase order not found" })
    if (po.cancellation) return raw(409, {}, { error: "surat pesanan sudah dibatalkan" })
    if (!body?.reason?.trim()) return raw(400, {}, { error: "alasan pembatalan wajib diisi" })
    if (!body?.cancelledByEmployee?.id) return raw(400, {}, { error: "karyawan yang membatalkan wajib dipilih" })

    po.status = "cancelled"
    po.cancellation = {
        cancelledAt: iso(new Date()),
        reason: body.reason.trim(),
        cancelledByEmployee: body.cancelledByEmployee,
        cancelledByEmail: "stub@example.com",
    }
    return po
}

function createPurchaseOrder(body) {
    const earlier = body?.idempotencyKey && purchaseOrders.find((po) => po.idempotencyKey === body.idempotencyKey)
    if (earlier) return raw(200, {}, { id: earlier.id, number: earlier.number, createdAt: earlier.createdAt, replayed: true })

    if (!purchaseOrderOptions.templates.some((t) => t.id === body?.templateId)) return raw(400, {}, { error: `template "${body?.templateId}" tidak dikenal` })

    const supplier = suppliers.find((s) => s.vmedisId === body?.supplierVmedisId)
    if (!supplier) return raw(404, {}, { error: "supplier not found" })

    const invalidItems = (body.items ?? []).flatMap((item, i) => (item.drugName?.trim() && item.quantity?.trim() ? [] : [i]))
    if (!body.items?.length || invalidItems.length) return raw(400, {}, { error: `${invalidItems.length} obat belum diisi nama atau jumlahnya`, invalidItems })

    const template = purchaseOrderOptions.templates.find((t) => t.id === body.templateId)
    const controlled = template.itemFields === "controlled"
    if (controlled) {
        const incomplete = body.items.flatMap((item, i) => {
            const details = drugVmedisDetails[item.drugVmedisCode]
            return details?.activeIngredient && details?.dosageFormStrength ? [] : [i]
        })
        if (incomplete.length) return raw(400, {}, { error: `${incomplete.length} obat belum diisi zat aktif atau bentuk & kekuatannya di Data Obat Vmedis`, invalidItems: incomplete })

        const invalid = body.items.flatMap((item, i) => (/^\d+$/.test(item.quantity.trim()) && Number(item.quantity) >= 1 && item.smallestPackage?.trim() ? [] : [i]))
        if (invalid.length) return raw(400, {}, { error: `${invalid.length} obat tidak valid: jumlah harus angka bulat dan kemasan terkecil wajib diisi`, invalidItems: invalid })
    }

    const signed = !!body.includePharmacistSignature || template.signatureMode === "wet"
    const createdAt = new Date()
    const sameSeries = purchaseOrders.filter((po) => po.templateId === body.templateId && po.createdAt.slice(0, 7) === iso(createdAt).slice(0, 7))
    const number = `${String(sameSeries.length + 1).padStart(3, "0")}/SP-${templateNumberCodes[body.templateId]}/AAF/${romanMonths[createdAt.getMonth()]}/${createdAt.getFullYear()}`
    const po = {
        id: purchaseOrders.length + 1,
        number,
        templateId: body.templateId,
        templateName: template.name,
        templateItemFields: template.itemFields,
        status: "active",
        cancellation: null,
        supplier: { vmedisId: supplier.vmedisId, name: supplier.name, address: supplier.address, city: supplier.city, phone: supplier.phone },
        itemCount: body.items.length,
        includePharmacistSignature: signed,
        signer: signed ? purchaseOrderOptions.signer : null,
        createdByEmployee: body.createdByEmployee,
        createdByEmail: "stub@example.com",
        createdAt: iso(createdAt),
        idempotencyKey: body.idempotencyKey,
        items: body.items.map((item, i) => {
            const details = controlled ? drugVmedisDetails[item.drugVmedisCode] : undefined
            return {
                position: i + 1,
                drugVmedisCode: item.drugVmedisCode,
                drugName: item.drugName,
                quantity: controlled ? String(Number(item.quantity)) : item.quantity,
                activeIngredient: details?.activeIngredient ?? null,
                dosageFormStrength: details?.dosageFormStrength ?? null,
                smallestPackage: controlled ? item.smallestPackage.trim() : null,
                quantityWords: controlled ? stubTerbilang(Number(item.quantity)) : null,
                note: controlled ? item.note?.trim() || null : null,
            }
        }),
    }
    purchaseOrders.push(po)
    return raw(201, {}, { id: po.id, number: po.number, createdAt: po.createdAt, replayed: false })
}

function listPurchaseOrders(q) {
    const query = (q.get("q") ?? "").toLowerCase()
    const matches = purchaseOrders
        .filter((po) => !query || po.number.toLowerCase().includes(query) || po.items.some((item) => item.drugName.toLowerCase().includes(query)))
        .filter((po) => !q.get("supplierVmedisId") || po.supplier.vmedisId === Number(q.get("supplierVmedisId")))
        .filter((po) => !q.get("templateId") || po.templateId === q.get("templateId"))
        .filter((po) => !q.get("createdByEmployeeId") || po.createdByEmployee.id === Number(q.get("createdByEmployeeId")))
        .filter((po) => !q.get("status") || po.status === q.get("status"))
        .filter((po) => (!q.get("from") || ymd(new Date(po.createdAt)) >= q.get("from")) && (!q.get("to") || ymd(new Date(po.createdAt)) <= q.get("to")))
        .reverse()
    const page = Number(q.get("page") ?? 1)
    const pageSize = Number(q.get("pageSize") ?? 20)
    return {
        purchaseOrders: matches.slice((page - 1) * pageSize, page * pageSize).map(({ items: _items, signer: _signer, supplier, ...po }) => ({ ...po, supplier: { vmedisId: supplier.vmedisId, name: supplier.name } })),
        total: matches.length,
        page,
        pageSize,
    }
}

function purchaseOrderPdf(m) {
    const po = purchaseOrders.find((p) => p.id === Number(m[1]))
    if (!po) return raw(404, {}, { error: "purchase order not found" })

    const filename = `${po.createdAt.slice(0, 10)} - ${po.supplier.name} - ${po.templateName} - ${po.number.replaceAll("/", "-")}${po.cancellation ? " - DIBATALKAN" : ""}.pdf`
    return raw(200, {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
    }, Buffer.from(tinyPdf(`Stub ${po.number}`)))
}

// Pay slips (slip gaji) of salary snapshots: a tiny PDF per snapshot, and a
// ZIP of a month's, named like HRIS names them.
function salarySlipFile(snapshot) {
    const name = employees.find((e) => e.id === snapshot.employeeID)?.name ?? `Karyawan #${snapshot.employeeID}`
    return { filename: `${snapshot.month} - ${name} - Slip Gaji.pdf`, content: Buffer.from(tinyPdf(`Stub Slip Gaji ${name}`)) }
}

function attachment(contentType, filename) {
    return {
        "Content-Type": contentType,
        "Content-Disposition": `attachment; filename="${filename}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
        "Cache-Control": "no-store",
    }
}

function salarySlipPdf(m) {
    const snapshot = salarySnapshots.find((s) => s.id === Number(m[1]))
    if (!snapshot) return raw(404, {}, { message: "snapshot not found" })

    const file = salarySlipFile(snapshot)
    return raw(200, attachment("application/pdf", file.filename), file.content)
}

function salarySlipsZip(_m, _body, params) {
    const month = params.get("month")
    if (!/^\d{4}-\d{2}$/.test(month ?? "")) return raw(400, {}, { message: "month is required" })

    const employeeID = params.get("employeeID")
    const snapshots = salarySnapshots.filter((s) =>
        s.month === month && (!employeeID || s.employeeID === Number(employeeID)))
    if (snapshots.length === 0) return raw(404, {}, { message: "no salary snapshots for this month" })

    return raw(200, attachment("application/zip", `${month} - Slip Gaji.zip`), storedZip(snapshots.map(salarySlipFile)))
}

// OCBC BI-FAST salary transfer file. A few participants (names exactly as
// OCBC spells them), and made-up bank accounts: Andi and Citra have one, Budi
// has none.
const bifastParticipants = [
    { bic: "CENAIDJA", name: "BANK CENTRAL ASIA" },
    { bic: "BMRIIDJA", name: "BANK MANDIRI TBK" },
    { bic: "PDJBIDJA", name: "BANK PEMBANGUNAN DAERAH JAWA BARAT & BANTEN" },
    { bic: "BSMDIDJA", name: "BANK SYARIAH INDONESIA" },
]

const bankAccounts = new Map([
    [1, { bankBIC: "BSMDIDJA", accountNumber: "1111111111", accountName: "ANDI CONTOH" }],
    [3, { bankBIC: "PDJBIDJA", accountNumber: "2222222222", accountName: "CITRA CONTOH" }],
])

function bankAccountView(employeeID) {
    const account = bankAccounts.get(employeeID)
    if (!account) return null
    const name = bifastParticipants.find((p) => p.bic === account.bankBIC)?.name ?? ""
    return { employeeID, ...account, bankName: name, createdAt: iso(daysAgo(10)), updatedAt: iso(daysAgo(1)) }
}

function getBankAccountRoute(m) {
    return bankAccountView(Number(m[1])) ?? raw(404, {}, { message: "bank account or employee not found" })
}

function putBankAccountRoute(m, body) {
    const bankBIC = String(body?.bankBIC ?? "").toUpperCase()
    const accountNumber = String(body?.accountNumber ?? "").trim()
    const accountName = String(body?.accountName ?? "").trim()
    if (!bifastParticipants.some((p) => p.bic === bankBIC)) return raw(400, {}, { message: "bank tidak ada di daftar BI-FAST OCBC" })
    if (!/^[0-9]{1,19}$/.test(accountNumber)) return raw(400, {}, { message: "nomor rekening harus 1 sampai 19 angka" })
    if (!accountName) return raw(400, {}, { message: "nama pemilik rekening wajib diisi" })
    bankAccounts.set(Number(m[1]), { bankBIC, accountNumber, accountName })
    return bankAccountView(Number(m[1]))
}

function deleteBankAccountRoute(m) {
    if (!bankAccounts.delete(Number(m[1]))) return raw(404, {}, { message: "bank account or employee not found" })
    return { message: "successfully deleted the bank account" }
}

function bifastRows(month, employeeID) {
    return salarySnapshots
        .filter((s) => s.month === month && (!employeeID || s.employeeID === Number(employeeID)))
        .map((s) => {
            const account = bankAccountView(s.employeeID)
            const eligible = account !== null && account.bankName !== "" && Number(s.salary.total) > 0
            return {
                employeeID: s.employeeID,
                snapshotID: s.id,
                employeeName: employees.find((e) => e.id === s.employeeID)?.name ?? `Karyawan #${s.employeeID}`,
                amount: s.salary.total,
                bankBIC: account?.bankBIC ?? "",
                bankName: account?.bankName ?? "",
                accountNumber: account?.accountNumber ?? "",
                accountName: account?.accountName ?? "",
                email: employees.find((e) => e.id === s.employeeID)?.email ?? "",
                eligible,
                reason: eligible ? null : account === null ? "missing_bank_account" : "non_positive_total",
            }
        })
        .sort((a, b) => a.employeeName.localeCompare(b.employeeName))
}

function bifastPreview(_m, _body, params) {
    const month = params.get("month")
    if (!/^\d{4}-\d{2}$/.test(month ?? "")) return raw(400, {}, { message: "parse month: invalid month" })
    const rows = bifastRows(month, params.get("employeeID"))
    if (rows.length === 0) return raw(404, {}, { message: "no salary snapshots for this month" })
    return { month, valueDate: ymd(now), debitAccountNo: "000000000000", duplicates: [], rows }
}

// Not OCBC's layout: one padded stub line per transfer, just to download.
function bifastFile(_m, body) {
    const month = body?.month
    const ids = body?.employeeIDs ?? []
    if (!/^\d{4}-\d{2}$/.test(month ?? "") || ids.length === 0) return raw(400, {}, { message: "month and employeeIDs are required" })
    const rows = bifastRows(month).filter((r) => ids.includes(r.employeeID))
    const bad = ids.filter((id) => !rows.some((r) => r.employeeID === id && r.eligible))
    if (bad.length > 0) {
        return raw(422, {}, { message: "karyawan tidak dapat ditransfer", employees: bad.map((id) => ({ employeeID: id, reason: "missing_bank_account" })) })
    }
    const content = rows.map((r) => `STUB GJ${month.replace("-", "")}-${r.employeeID} ${r.amount}`.padEnd(7709, " ") + "\r\n").join("")
    const filename = `OCBC_BIFAST_GAJI_${month}_${ymd(now).replaceAll("-", "")}.txt`
    return raw(200, attachment("text/plain; charset=us-ascii", filename), Buffer.from(content, "ascii"))
}

// A ZIP of uncompressed ("stored") files.
function storedZip(files) {
    const locals = []
    const centrals = []
    let offset = 0

    for (const { filename, content } of files) {
        const name = Buffer.from(filename)
        const crc = crc32(content)

        const local = Buffer.alloc(30)
        local.writeUInt32LE(0x04034b50, 0)
        local.writeUInt16LE(20, 4)
        local.writeUInt16LE(0x0800, 6) // UTF-8 names
        local.writeUInt32LE(crc, 14)
        local.writeUInt32LE(content.length, 18)
        local.writeUInt32LE(content.length, 22)
        local.writeUInt16LE(name.length, 26)
        locals.push(local, name, content)

        const central = Buffer.alloc(46)
        central.writeUInt32LE(0x02014b50, 0)
        central.writeUInt16LE(20, 4)
        central.writeUInt16LE(20, 6)
        central.writeUInt16LE(0x0800, 8)
        central.writeUInt32LE(crc, 16)
        central.writeUInt32LE(content.length, 20)
        central.writeUInt32LE(content.length, 24)
        central.writeUInt16LE(name.length, 28)
        central.writeUInt32LE(offset, 42)
        centrals.push(central, name)

        offset += local.length + name.length + content.length
    }

    const centralSize = centrals.reduce((n, b) => n + b.length, 0)
    const end = Buffer.alloc(22)
    end.writeUInt32LE(0x06054b50, 0)
    end.writeUInt16LE(files.length, 8)
    end.writeUInt16LE(files.length, 10)
    end.writeUInt32LE(centralSize, 12)
    end.writeUInt32LE(offset, 16)

    return Buffer.concat([...locals, ...centrals, end])
}

// A one-page PDF with a line of text.
function tinyPdf(text) {
    const objects = [
        "<< /Type /Catalog /Pages 2 0 R >>",
        "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
        null,
        "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]
    const stream = `BT /F1 18 Tf 72 770 Td (${text.replace(/[()\\]/g, "")}) Tj ET`
    objects[3] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`

    let pdf = "%PDF-1.4\n"
    const offsets = objects.map((obj, i) => {
        const offset = pdf.length
        pdf += `${i + 1} 0 obj\n${obj}\nendobj\n`
        return offset
    })
    const xref = pdf.length
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
    pdf += offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")
    pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
    return pdf
}

// Invoice lists (Daftar Penjualan, Daftar Faktur Pembelian): a few dozen
// invoices filtered, searched and paginated like the real v2 endpoints.
const rupiah = (n) => (n < 0 ? "-" : "") + "Rp " + Math.abs(Math.round(n)).toLocaleString("id-ID")
const shortDate = (d) => d.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" })
const shortDateTime = (d) => `${shortDate(d)} ${d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", hour12: false })}`
const compactYmd = (d) => ymd(d).replaceAll("-", "")

const saleInvoices = Array.from({ length: 60 }, (_, i) => {
    const soldAt = new Date(now.getTime() - i * 37 * 60 * 1000)
    const shiftName = soldAt.getHours() < 14 ? "PAGI" : "SIANG"
    const cashier = shiftName === "PAGI" ? "andi" : "citra"
    const lines = drugsV1.slice(0, 1 + (i % drugsV1.length)).map((d, j) => {
        const amount = 1 + ((i + j) % 3)
        const price = d.units.at(-1).priceOne
        return { drug: d, amount, unit: d.units.at(-1).unit, price, discount: j === 1 ? 500 : 0, tuslah: 0, total: amount * price - (j === 1 ? 500 : 0) }
    })
    return {
        number: `PJ${compactYmd(soldAt).slice(2)}${String(1000 + i)}`,
        soldAt,
        shift: `${compactYmd(soldAt)}-${shiftName}-${cashier}`,
        shiftName,
        cashier,
        salesman: i % 4 === 0 ? "Yola" : "",
        patient: i % 3 === 0 ? `Pasien ${i}` : "",
        doctor: i % 7 === 0 ? "dr. Contoh" : "",
        payment: ["TUNAI", "TUNAI", "KARTU", "KREDIT"][i % 4],
        lines,
        total: lines.reduce((sum, l) => sum + l.total, 0),
    }
})

// Sale returns (Retur Penjualan): every fifth invoice had its first line
// returned, the tenth wholly, some on a later day; the twentieth twice.
const returnOf = (s, i, lines, returnedAt) => ({
    id: String(9000 + i),
    number: `RJ${compactYmd(returnedAt).slice(2)}${String(100 + i)}`,
    sale: s,
    returnedAt,
    shift: `${compactYmd(returnedAt)}-${returnedAt.getHours() < 14 ? "PAGI" : "SIANG"}-andi`,
    shiftName: returnedAt.getHours() < 14 ? "PAGI" : "SIANG",
    cashier: "andi",
    payment: i % 2 ? "NON TUNAI" : "TUNAI",
    lines,
    total: lines.reduce((sum, l) => sum + l.total, 0),
})
const saleReturns = saleInvoices.flatMap((s, i) => {
    if (i % 5 !== 0) return []
    const whole = i === 10
    // Older invoices were returned the next day, newer ones minutes later.
    const returnedAt = new Date(s.soldAt.getTime() + (i >= 40 && i % 2 === 0 ? 26 * 60 : 10) * 60 * 1000)
    const first = returnOf(s, i, whole ? s.lines : s.lines.slice(0, 1).map((l) => ({ ...l, amount: 1, total: l.price - l.discount })), returnedAt)
    if (i !== 20) return [first]
    return [first, returnOf(s, 1, s.lines.slice(0, 1).map((l) => ({ ...l, amount: 1, total: l.price })), new Date(returnedAt.getTime() + 60 * 60 * 1000))]
}).filter((r) => r.returnedAt <= now)
const returnsOfSale = (s) => saleReturns.filter((r) => r.sale === s)
const returnedTotal = (s) => returnsOfSale(s).reduce((sum, r) => sum + r.total, 0)
const saleReturnsSince = "2026-01-01"

const procurementInvoices = Array.from({ length: 14 }, (_, i) => {
    const date = daysAgo(i * 2)
    const lines = drugsV1.slice(0, 1 + (i % drugsV1.length)).map((d, j) => ({
        drug: d, amount: 2 + j, unit: d.units[0].unit, price: d.units[0].priceOne, discounts: [j, 0, 0], total: (2 + j) * d.units[0].priceOne,
    }))
    const subtotal = lines.reduce((sum, l) => sum + l.total, 0)
    const tax = Math.round(subtotal * 0.11)
    return {
        number: i % 3 === 0 ? `INV/${ymd(date).slice(0, 7)}/${100 + i}` : `F-${2000 + i}`,
        date,
        inputAt: new Date(date.getTime() + 3 * 60 * 60 * 1000),
        supplier: suppliers[i % suppliers.length]?.name ?? "PT Sumber Sehat",
        paymentType: ["HUTANG", "TUNAI", "KONSINYASI"][i % 3],
        account: i % 3 === 1 ? "Kas" : "",
        operator: i % 2 ? "adi" : "budi",
        lines,
        tax,
        total: subtotal + tax,
    }
})

function inRange(date, q) {
    const from = q.get("from") ?? ymd(now)
    const until = q.get("until") ?? q.get("to") ?? from
    return ymd(date) >= from && ymd(date) <= until
}

function filteredList(all, q, { dateOf, search, filters, summary, header, columns, idOf = (x) => x.number, badges = () => undefined, noun = "faktur", coveredSince, sortable = false }) {
    const inDates = all.filter((x) => inRange(dateOf(x), q))
    const text = (q.get("q") ?? "").toLowerCase()
    const matching = inDates.filter((x) =>
        (!text || search(x).some((s) => s.toLowerCase().includes(text))) &&
        filters.every(([id, , value]) => q.getAll(id).length === 0 || q.getAll(id).includes(value(x))))
    // Array.sort is stable, so equal totals stay newest first.
    const sort = sortable ? q.get("sort") : null
    if (sort === "total_asc") matching.sort((x, y) => x.total - y.total)
    if (sort === "total_desc") matching.sort((x, y) => y.total - x.total)
    const page = Number(q.get("page") ?? 1)
    const pageSize = Number(q.get("pageSize") ?? 50)
    const total = matching.reduce((sum, x) => sum + x.total, 0)
    const distinct = (value) => [...new Set(inDates.map(value).filter(Boolean))].sort()
    return {
        summary: summary(matching),
        table: {
            header,
            rows: matching.slice((page - 1) * pageSize, page * pageSize).map((x) => ({ id: idOf(x), columns: columns(x), badges: badges(x) })),
            footer: ["Total", `${matching.length} ${noun}`, ...Array(header.length - 3).fill(""), rupiah(total)],
            align: header.map((_, i) => (i >= header.length - 2 ? "right" : "left")),
        },
        filters: filters.map(([id, label, value, optionLabel]) => ({
            id, label, options: distinct(value).map((v) => ({ value: v, label: optionLabel?.(v) ?? v })),
        })),
        pagination: { page, pageSize, total: matching.length },
        lastUpdatedAt: iso(new Date(now.getTime() - 10 * 60 * 1000)),
        stale: false,
        ...(coveredSince ? { coveredSince } : {}),
    }
}

const countAndTotal = (xs, label) => ({ label, value: rupiah(xs.reduce((s, x) => s + x.total, 0)), sub: `${xs.length} faktur` })
const dash = (s) => s || "—"

function listSaleInvoices(_m, _b, q) {
    return filteredList(saleInvoices, q, {
        dateOf: (s) => s.soldAt,
        search: (s) => [s.number, s.patient, s.doctor, ...s.lines.flatMap((l) => [l.drug.name, l.drug.vmedisCode])],
        filters: [
            ["payment", "Jenis Pembayaran", (s) => s.payment],
            ["shift", "Shift", (s) => s.shift, (code) => code.split("-").slice(1).join(" · ")],
            ["cashier", "Kasir", (s) => s.cashier],
            ["salesman", "Sales", (s) => s.salesman],
        ],
        summary: (xs) => {
            const cash = xs.filter((s) => s.payment === "TUNAI")
            const total = xs.reduce((sum, s) => sum + s.total, 0)
            const returns = saleReturns.filter((r) => inRange(r.returnedAt, q))
            const returned = returns.reduce((sum, r) => sum + r.total, 0)
            return [
                countAndTotal(xs, "Total Penjualan"),
                { label: "Retur", value: rupiah(-returned), sub: `${returns.length} retur` },
                { label: "Penjualan Bersih", value: rupiah(total - returned), sub: "penjualan − retur" },
                { label: "Banyak Faktur", value: String(xs.length), sub: `rata-rata ${rupiah(xs.length ? total / xs.length : 0)} / faktur` },
                countAndTotal(cash, "Tunai"),
                countAndTotal(xs.filter((s) => s.payment !== "TUNAI"), "Non-tunai"),
                countAndTotal(xs.filter((s) => s.payment === "KARTU"), "Kartu (EDC + transfer)"),
                countAndTotal(xs.filter((s) => s.payment === "KREDIT"), "Kredit"),
            ]
        },
        header: ["Waktu", "No. Faktur", "Shift", "Kasir", "Sales", "Pasien", "Dokter", "Jenis", "Item", "Total"],
        columns: (s) => [shortDateTime(s.soldAt), s.number, s.shiftName, s.cashier, dash(s.salesman), dash(s.patient), dash(s.doctor), s.payment, String(s.lines.length), rupiah(s.total)],
        badges: (s) => {
            const returned = returnedTotal(s)
            if (!returned) return undefined
            return [returned >= s.total ? { label: "Diretur semua", tone: "danger" } : { label: `Retur ${rupiah(returned)}`, tone: "warning" }]
        },
        coveredSince: saleReturnsSince,
        sortable: true,
    })
}

function getSaleInvoice(m) {
    const s = saleInvoices.find((x) => x.number === decodeURIComponent(m[1]))
    if (!s) return raw(404, {}, { error: "invoice not found" })
    const sum = (f) => s.lines.reduce((acc, l) => acc + f(l), 0)
    return {
        id: s.number,
        title: `Faktur Penjualan ${s.number}`,
        date: ymd(s.soldAt),
        meta: [
            ["Waktu", shortDateTime(s.soldAt)], ["Shift", s.shiftName], ["Kasir", s.cashier], ["Sales", dash(s.salesman)],
            ["Pasien", dash(s.patient)], ["Dokter", dash(s.doctor)], ["Jenis Pembayaran", s.payment],
        ].map(([label, value]) => ({ label, value })),
        items: {
            header: ["Obat", "Batch", "Kategori Harga", "Jumlah", "Harga Satuan", "Diskon", "Tuslah + Embalase", "Total"],
            rows: s.lines.map((l, i) => ({
                id: String(i + 1),
                columns: [`${l.drug.name} (${l.drug.vmedisCode})`, "B001 (ED : 2028-06-01)", "Harga Jual 1", `${l.amount} ${l.unit}`, rupiah(l.price), rupiah(l.discount), rupiah(l.tuslah), rupiah(l.total)],
            })),
            align: ["left", "left", "left", "right", "right", "right", "right", "right"],
        },
        totals: [
            { label: "Subtotal obat", value: rupiah(sum((l) => l.amount * l.price)) },
            { label: "Tuslah + Embalase", value: rupiah(0) },
            { label: "Diskon", value: rupiah(-sum((l) => l.discount)) },
            { label: "Total Faktur", value: rupiah(s.total), emphasis: !returnsOfSale(s).length },
            ...(returnsOfSale(s).length ? [
                { label: "Retur", value: rupiah(-returnedTotal(s)) },
                { label: "Setelah retur", value: rupiah(s.total - returnedTotal(s)), emphasis: true },
            ] : []),
        ],
        ...(returnsOfSale(s).length ? {
            returns: returnsOfSale(s).map((r) => ({
                id: r.id,
                title: `Retur ${shortDateTime(r.returnedAt)}`,
                meta: [["Waktu Retur", shortDateTime(r.returnedAt)], ["Shift", r.shiftName], ["Kasir", r.cashier], ["Pembayaran Retur", r.payment]].map(([label, value]) => ({ label, value })),
                items: returnItems(r),
                totals: returnTotals(r),
            })),
            links: returnsOfSale(s).map((r) => ({ label: `Lihat retur ${shortDateTime(r.returnedAt)}`, kind: "sale-return", id: r.id })),
        } : {}),
    }
}

function returnItems(r) {
    return {
        header: ["Obat", "Batch", "Tgl. Expired", "Kategori Harga", "Jumlah", "Harga Satuan", "Potongan", "Total"],
        rows: r.lines.map((l, i) => ({
            id: `${r.id}-${i + 1}`,
            columns: [`${l.drug.name} (${l.drug.vmedisCode})`, "B001", "1 Jun 2028", "Harga Jual 1", `${l.amount} ${l.unit}`, rupiah(l.price), rupiah(l.amount === 1 ? 0 : l.discount), rupiah(l.total)],
        })),
        align: ["left", "left", "left", "left", "right", "right", "right", "right"],
    }
}

function returnTotals(r) {
    return [
        { label: "Subtotal", value: rupiah(r.total) },
        { label: "Diskon", value: rupiah(0) },
        { label: "Pajak", value: rupiah(0) },
        { label: "Total Retur", value: rupiah(r.total), emphasis: true },
    ]
}

function listSaleReturns(_m, _b, q) {
    return filteredList(saleReturns, q, {
        dateOf: (r) => r.returnedAt,
        search: (r) => [r.number, r.sale.number, r.sale.patient, ...r.lines.flatMap((l) => [l.drug.name, l.drug.vmedisCode])],
        filters: [
            ["payment", "Pembayaran Retur", (r) => r.payment],
            ["shift", "Shift", (r) => r.shift, (code) => code.split("-").slice(1).join(" · ")],
            ["cashier", "Kasir", (r) => r.cashier],
        ],
        summary: (xs) => [
            { ...countAndTotal(xs, "Total Retur"), sub: `${xs.length} retur` },
            { ...countAndTotal(xs.filter((r) => r.payment === "TUNAI"), "Dikembalikan Tunai"), sub: `${xs.filter((r) => r.payment === "TUNAI").length} retur` },
            { ...countAndTotal(xs.filter((r) => r.payment !== "TUNAI"), "Dikembalikan Non-tunai"), sub: `${xs.filter((r) => r.payment !== "TUNAI").length} retur` },
        ],
        header: ["Waktu Retur", "No. Faktur", "Tgl. Jual", "Shift", "Kasir", "Pasien", "Pembayaran", "Item", "Total"],
        columns: (r) => [shortDateTime(r.returnedAt), r.sale.number, shortDate(r.sale.soldAt), r.shiftName, r.cashier, dash(r.sale.patient), r.payment, String(r.lines.length), rupiah(r.total)],
        idOf: (r) => r.id,
        noun: "retur",
        coveredSince: saleReturnsSince,
    })
}

function getSaleReturn(m) {
    const r = saleReturns.find((x) => x.id === decodeURIComponent(m[1]))
    if (!r) return raw(404, {}, { error: "sale return not found" })
    return {
        id: r.id,
        title: `Retur Penjualan ${r.sale.number}`,
        date: ymd(r.returnedAt),
        meta: [
            ["Waktu Retur", shortDateTime(r.returnedAt)], ["No. Retur", r.number], ["No. Faktur", r.sale.number],
            ["Tgl. Jual", shortDateTime(r.sale.soldAt)], ["Shift", r.shiftName], ["Kasir", r.cashier],
            ["Pasien", dash(r.sale.patient)], ["Dokter", dash(r.sale.doctor)], ["No. Resep", "—"],
            ["Jenis Faktur", r.sale.payment], ["Pembayaran Retur", r.payment],
        ].map(([label, value]) => ({ label, value })),
        items: returnItems(r),
        totals: returnTotals(r),
        links: [{ label: "Lihat faktur asal", kind: "sale-invoice", id: r.sale.number }],
    }
}

function listProcurementInvoices(_m, _b, q) {
    return filteredList(procurementInvoices, q, {
        dateOf: (p) => p.date,
        search: (p) => [p.number, p.supplier, ...p.lines.flatMap((l) => [l.drug.name, l.drug.vmedisCode])],
        filters: [
            ["supplier", "Supplier", (p) => p.supplier],
            ["paymentType", "Jenis", (p) => p.paymentType],
            ["account", "Akun", (p) => p.account],
            ["operator", "Petugas", (p) => p.operator],
        ],
        summary: (xs) => [
            countAndTotal(xs, "Total Pembelian"),
            countAndTotal(xs.filter((p) => p.paymentType === "TUNAI"), "Tunai"),
            countAndTotal(xs.filter((p) => p.paymentType === "HUTANG"), "Hutang"),
            countAndTotal(xs.filter((p) => p.paymentType === "KONSINYASI"), "Konsinyasi"),
        ],
        header: ["Tgl. Faktur", "No. Faktur", "Supplier", "Jenis", "Akun", "Petugas", "Diinput", "Item", "Total"],
        columns: (p) => [shortDate(p.date), p.number, p.supplier, p.paymentType, dash(p.account), p.operator, shortDateTime(p.inputAt), String(p.lines.length), rupiah(p.total)],
    })
}

function getProcurementInvoice(m) {
    const p = procurementInvoices.find((x) => x.number === decodeURIComponent(m[1]))
    if (!p) return raw(404, {}, { error: "invoice not found" })
    return {
        id: p.number,
        title: `Faktur Pembelian ${p.number}`,
        date: ymd(p.date),
        meta: [
            ["Supplier", p.supplier], ["Tgl. Faktur", shortDate(p.date)], ["Diinput", shortDateTime(p.inputAt)], ["Jenis", p.paymentType],
            ["Akun", dash(p.account)], ["Gudang", "GUDANG UTAMA"], ["Petugas", p.operator], ["Diskon tunai", "0%"],
        ].map(([label, value]) => ({ label, value })),
        items: {
            header: ["Obat", "Batch / ED", "Jumlah", "Harga Dasar", "Diskon 1/2/3", "Total"],
            rows: p.lines.map((l, i) => ({
                id: String(i + 1),
                columns: [`${l.drug.name} (${l.drug.vmedisCode})`, "B001 · ED 01 Jun 2028", `${l.amount} ${l.unit}`, rupiah(l.price), l.discounts.map((d) => `${d}%`).join(" / "), rupiah(l.total)],
            })),
            align: ["left", "left", "right", "right", "right", "right"],
        },
        totals: [
            { label: "Subtotal obat", value: rupiah(p.total - p.tax) },
            { label: "Diskon faktur (0%)", value: rupiah(0) },
            { label: "Pajak (11%)", value: rupiah(p.tax) },
            { label: "Biaya lain-lain", value: rupiah(0) },
            { label: "Total Faktur", value: rupiah(p.total), emphasis: true },
        ],
    }
}

// Pembayaran Hutang: unpaid supplier invoices (made up), supplier bank
// accounts and the OCBC files made from them. Files are kept in memory.
const debtSuppliers = [
    { vmedisId: 11, name: "PT SUMBER SEHAT" },
    { vmedisId: 12, name: "PT MEDIKA JAYA" },
    { vmedisId: 13, name: "CV FARMA MANDIRI" },
]

const unpaidDebts = [
    [501, "FKT-2611-0042", "PO-0101", 40, 11, "1250000", "0", "0"],
    [502, "FKT-2611-0057", "PO-0102", 33, 11, "875500.50", "200000", "0"],
    [503, "INV/MJ/2611/118", "", 25, 12, "3420000", "0", "120000"],
    [504, "INV/MJ/2612/007", "PO-0110", 8, 12, "1980000", "0", "0"],
    [505, "FM-778", "", 5, 13, "640000", "0", "0"],
].map(([vmedisId, invoiceNumber, poNumber, age, supplierId, total, paid, returned]) => ({
    vmedisId,
    invoiceNumber,
    poNumber,
    invoiceDate: iso(daysAgo(age)),
    supplier: debtSuppliers.find((s) => s.vmedisId === supplierId),
    debtTotal: total,
    paidTotal: paid,
    returnTotal: returned,
    outstanding: String(Number(total) - Number(paid) - Number(returned)),
}))

// Keyed by supplier Vmedis ID: 11-13 are the suppliers with debts, 1-2 the
// ones in Daftar Supplier. Placeholder accounts only.
const supplierAccounts = new Map([
    [1, { bankBIC: "BMRIIDJA", accountNumber: "1111111111", accountName: "PT SUMBER SEHAT" }],
    [11, { bankBIC: "CENAIDJA", accountNumber: "3333333333", accountName: "PT SUMBER SEHAT" }],
])
// Who last saved each account, and when.
const supplierAccountUpdates = new Map(
    [...supplierAccounts.keys()].map((id) => [id, { updatedByEmail: "admin@example.com", updatedAt: iso(daysAgo(7)) }]),
)
const supplierAccountChanges = new Map()
const vmedisAccountHints = new Map([[12, "BCA 4444444444 a.n. PT MEDIKA JAYA"]])
const debtFiles = []

function supplierAccountView(id) {
    const account = supplierAccounts.get(id)
    if (!account) return null
    return { ...account, bankName: bifastParticipants.find((p) => p.bic === account.bankBIC)?.name ?? "" }
}

function debtView(d) {
    const inEarlierFiles = debtFiles
        .filter((f) => f.transfers.some((t) => t.invoices.some((i) => i.vmedisId === d.vmedisId)))
        .map((f) => ({ fileId: f.id, filename: f.filename, createdAt: f.createdAt }))
    return { ...d, inEarlierFiles }
}

function listDebts() {
    return {
        fetchedAt: iso(new Date()),
        debts: unpaidDebts.map(debtView),
        suppliers: debtSuppliers.map((s) => ({
            ...s,
            bankAccount: supplierAccountView(s.vmedisId),
            vmedisAccountHint: vmedisAccountHints.get(s.vmedisId) ?? "",
            accountChangedSinceLastFile: false,
        })),
        remarkMaxLen: 100,
        configured: true,
        debitAccountNo: "000000000000",
    }
}

function previewDebts(_m, body) {
    const ids = body?.invoiceIds ?? []
    const chosen = unpaidDebts.filter((d) => ids.includes(d.vmedisId))
    const gone = ids.filter((id) => !chosen.some((d) => d.vmedisId === id))
    if (gone.length > 0) {
        return raw(409, {}, { error: "invoices changed", changedInvoices: gone.map((vmedisId) => ({ vmedisId, reason: "gone" })) })
    }
    const bySupplier = Map.groupBy(chosen, (d) => d.supplier.vmedisId)
    const transfers = [...bySupplier.values()].map((invoices) => {
        invoices.sort((a, b) => a.invoiceDate.localeCompare(b.invoiceDate))
        const total = invoices.reduce((s, d) => s + Number(d.outstanding), 0)
        const supplier = invoices[0].supplier
        return {
            supplier,
            invoices: invoices.map(debtView),
            outstandingTotal: total.toFixed(2),
            amount: String(Math.ceil(total)),
            defaultRemark: invoices.map((d) => d.invoiceNumber.toUpperCase().replace(/[^A-Z0-9 ,./'-]/g, "")).join(" "),
            bankAccount: supplierAccountView(supplier.vmedisId),
            vmedisAccountHint: vmedisAccountHints.get(supplier.vmedisId) ?? "",
            accountChangedSinceLastFile: false,
        }
    })
    return { fetchedAt: iso(new Date()), transfers, remarkMaxLen: 100 }
}

function listSupplierAccounts() {
    return [...supplierAccounts.keys()]
        .sort((a, b) => a - b)
        .map((id) => ({ supplierVmedisId: id, bankAccount: supplierAccountView(id), ...supplierAccountUpdates.get(id) }))
}

function supplierAccountResponse(id) {
    const listed = suppliers.find((s) => s.vmedisId === id)
    return {
        supplier: debtSuppliers.find((s) => s.vmedisId === id) ?? (listed ? { vmedisId: id, name: listed.name } : { vmedisId: id, name: `Supplier #${id}` }),
        bankAccount: supplierAccountView(id),
        vmedisAccountHint: vmedisAccountHints.get(id) ?? listed?.bankAccountNumber ?? "",
        changes: supplierAccountChanges.get(id) ?? [],
    }
}

function putSupplierAccount(m, body) {
    const id = Number(m[1])
    const bankBIC = String(body?.bankBIC ?? "").toUpperCase()
    const accountNumber = String(body?.accountNumber ?? "").trim()
    const accountName = String(body?.accountName ?? "").trim()
    if (!bifastParticipants.some((p) => p.bic === bankBIC)) return raw(400, {}, { error: "bank tidak ada di daftar BI-FAST OCBC" })
    if (!/^[0-9]{1,19}$/.test(accountNumber)) return raw(400, {}, { error: "nomor rekening harus 1 sampai 19 angka" })
    if (!accountName) return raw(400, {}, { error: "nama pemilik rekening wajib diisi" })
    const old = supplierAccountView(id)
    supplierAccounts.set(id, { bankBIC, accountNumber, accountName })
    supplierAccountUpdates.set(id, { updatedByEmail: "admin@example.com", updatedAt: iso(new Date()) })
    supplierAccountChanges.set(id, [
        { changedAt: iso(new Date()), changedByEmail: "admin@example.com", old, new: supplierAccountView(id), fileId: null },
        ...(supplierAccountChanges.get(id) ?? []),
    ])
    return supplierAccountResponse(id)
}

const debtPayees = [
    { id: 1, name: "Tukang Servis AC", bankBIC: "BMRIIDJA", accountNumber: "5555555555", accountName: "BUDI" },
]

const payeeChanges = new Map([
    [1, [{ changedAt: iso(new Date()), changedByEmail: "admin@example.com", old: null, new: payeeState(debtPayees[0]) }]],
])

function payeeState(p) {
    const { bankAccount, name } = payeeView(p)
    return { name, bankAccount }
}

function logPayeeChange(id, old, next) {
    payeeChanges.set(id, [
        { changedAt: iso(new Date()), changedByEmail: "admin@example.com", old, new: next },
        ...(payeeChanges.get(id) ?? []),
    ])
}

function deletePayee(m) {
    const index = debtPayees.findIndex((p) => p.id === Number(m[1]))
    if (index < 0) return raw(404, {}, { error: "penerima tersimpan tidak ditemukan" })
    const [payee] = debtPayees.splice(index, 1)
    logPayeeChange(payee.id, payeeState(payee), null)
    return raw(204, {}, Buffer.alloc(0))
}

function getPayeeChanges(m) {
    const changes = payeeChanges.get(Number(m[1]))
    if (!changes) return raw(404, {}, { error: "penerima tersimpan tidak ditemukan" })
    return changes
}

function payeeView(p) {
    const { bankBIC, accountNumber, accountName, ...rest } = p
    return {
        ...rest,
        bankAccount: { bankBIC, accountNumber, accountName, bankName: bifastParticipants.find((b) => b.bic === bankBIC)?.name ?? "" },
        createdAt: iso(new Date()),
        updatedAt: iso(new Date()),
        updatedByEmail: "admin@example.com",
    }
}

function savePayee(m, body) {
    const id = m[1] ? Number(m[1]) : 0
    const name = String(body?.name ?? "").trim().replace(/\s+/g, " ")
    const account = body?.bankAccount ?? {}
    const bankBIC = String(account.bankBIC ?? "").toUpperCase()
    const accountNumber = String(account.accountNumber ?? "").trim()
    const accountName = String(account.accountName ?? "").trim().toUpperCase()
    const problem = (field, message) => raw(422, {}, { error: "transfer belum valid", problems: [{ index: -1, field, message }] })
    if (!name) return problem("name", "nama penerima wajib diisi")
    if (debtPayees.some((p) => p.id !== id && p.name.toLowerCase() === name.toLowerCase())) {
        return problem("name", `penerima bernama "${name}" sudah tersimpan; pilih dari penerima tersimpan`)
    }
    if (!bifastParticipants.some((p) => p.bic === bankBIC)) return problem("bankAccount.bankBIC", "bank tidak ada di daftar peserta BI-FAST OCBC")
    if (!/^[0-9]{1,19}$/.test(accountNumber)) return problem("bankAccount.accountNumber", "nomor rekening harus 1-19 angka")
    if (!accountName) return problem("bankAccount.accountName", "nama pemilik rekening wajib diisi")
    const fields = { name, bankBIC, accountNumber, accountName }
    if (id) {
        const payee = debtPayees.find((p) => p.id === id)
        if (!payee) return raw(404, {}, { error: "penerima tersimpan tidak ditemukan" })
        const old = payeeState(payee)
        Object.assign(payee, fields)
        if (JSON.stringify(old) !== JSON.stringify(payeeState(payee))) logPayeeChange(id, old, payeeState(payee))
        return payeeView(payee)
    }
    const payee = { id: Math.max(0, ...debtPayees.map((p) => p.id), ...payeeChanges.keys()) + 1, ...fields }
    debtPayees.push(payee)
    logPayeeChange(payee.id, null, payeeState(payee))
    return raw(201, {}, payeeView(payee))
}

function fileSummary(f) {
    const { transfers: _transfers, content: _content, sha256: _sha, ...summary } = f
    return summary
}

function listDebtFiles(_m, _b, q) {
    const from = q.get("from")
    const to = q.get("to")
    const createdBy = q.get("createdBy")
    const text = (q.get("q") ?? "").toLowerCase()
    const page = Number(q.get("page") ?? 1)
    const pageSize = Number(q.get("pageSize") ?? 20)
    const files = debtFiles
        .filter((f) => !from || ymd(new Date(f.createdAt)) >= from)
        .filter((f) => !to || ymd(new Date(f.createdAt)) <= to)
        .filter((f) => !createdBy || f.createdByEmail === createdBy)
        .filter((f) => !text || JSON.stringify([f.filename, f.payees, f.transfers.map((t) => t.invoices.map((i) => i.invoiceNumber))]).toLowerCase().includes(text))
        .toReversed()
    return { files: files.slice((page - 1) * pageSize, page * pageSize).map(fileSummary), total: files.length, page, pageSize }
}

// Not OCBC's layout: one padded stub line per transfer, just to download.
function createDebtFile(_m, body) {
    const transfers = body?.transfers ?? []
    if (!body?.valueDate || transfers.length === 0) return raw(400, {}, { error: "valueDate and transfers are required" })
    const existing = debtFiles.find((f) => f.requestId === body.requestId)
    const created = new Date()
    const yymm = ymd(created).slice(2, 7).replace("-", "")
    const seq = debtFiles.length + 1
    const file = existing ?? {
        id: seq,
        requestId: body.requestId,
        filename: `OCBC_BIFAST_HUTANG_${ymd(created).replaceAll("-", "")}_${String(seq).padStart(3, "0")}.txt`,
        createdAt: iso(created),
        createdByEmail: "admin@example.com",
        valueDate: body.valueDate,
        transferCount: transfers.length,
        invoiceCount: transfers.reduce((s, t) => s + t.invoices.length, 0),
        total: transfers.reduce((s, t) => s + Number(t.amount), 0).toFixed(2),
        payees: [],
        sha256: "0".repeat(64),
        transfers: transfers.map((t, i) => {
            const supplier = debtSuppliers.find((s) => s.vmedisId === t.supplierVmedisId) ?? null
            const payee = debtPayees.find((p) => p.id === t.payeeId) ?? null
            const account = t.bankAccount ?? (payee ? payeeView(payee).bankAccount : supplierAccounts.get(t.supplierVmedisId))
            if (t.saveBankAccount && t.bankAccount && supplier) supplierAccounts.set(supplier.vmedisId, t.bankAccount)
            const invoices = t.invoices.map(({ vmedisId }) => unpaidDebts.find((d) => d.vmedisId === vmedisId)).filter(Boolean)
            const outstandingTotal = invoices.reduce((s, d) => s + Number(d.outstanding), 0).toFixed(2)
            return {
                position: i + 1,
                customerRef: `HT${yymm}-${seq}-${i + 1}`,
                supplier,
                payeeId: payee?.id ?? null,
                manual: Boolean(t.manual),
                payeeName: supplier?.name ?? payee?.name ?? t.payeeName ?? "",
                bankAccount: { ...account, bankName: bifastParticipants.find((p) => p.bic === account?.bankBIC)?.name ?? "" },
                accountSource:
                    t.manual && !supplier && !payee ? "manual" : t.bankAccount && !t.saveBankAccount ? "one_time" : "saved",
                amount: t.amount,
                outstandingTotal,
                remark: t.remark,
                amountEdited: Number(t.amount) !== Math.ceil(Number(outstandingTotal)),
                remarkEdited: false,
                invoices: invoices.map((d) => ({
                    vmedisId: d.vmedisId,
                    invoiceNumber: d.invoiceNumber,
                    invoiceDate: d.invoiceDate,
                    debtTotal: d.debtTotal,
                    outstanding: d.outstanding,
                })),
            }
        }),
    }
    if (!existing) {
        file.payees = file.transfers.map((t) => t.payeeName)
        file.content = file.transfers.map((t) => `STUB ${t.customerRef} ${t.amount}`.padEnd(7709, " ") + "\r\n").join("")
        debtFiles.push(file)
    }
    return raw(200, { ...attachment("text/plain; charset=us-ascii", file.filename), "X-File-Id": String(file.id), "Access-Control-Expose-Headers": "Content-Disposition, X-File-Id" }, Buffer.from(file.content, "ascii"))
}

function getDebtFile(m) {
    const file = debtFiles.find((f) => f.id === Number(m[1]))
    if (!file) return raw(404, {}, { error: "file not found" })
    const { content: _content, requestId: _requestId, ...detail } = file
    return detail
}

function downloadDebtFile(m) {
    const file = debtFiles.find((f) => f.id === Number(m[1]))
    if (!file) return raw(404, {}, { error: "file not found" })
    return raw(200, { ...attachment("text/plain; charset=us-ascii", file.filename), "X-File-Id": String(file.id) }, Buffer.from(file.content, "ascii"))
}

// ---------------------------------------------------------------------------
// Routes: [method, path regex (after /vmedis/api or /hris/api), handler]
// ---------------------------------------------------------------------------

const vmedis = [
    ["POST", /^\/v1\/users\/login$/, (_m, body) => {
        // No email (a bare curl) stays admin, as before.
        const email = body?.email ?? "admin@example.com"
        return { email, role: body?.email ? roleOfEmail(email) : "admin" }
    }],
    ["GET", /^\/v1\/drugs$/, () => ({ drugs: drugsV1 })],
    ["GET", /^\/v2\/drugs$/, (_m, _b, q, headers) => q.get("format") === "columns"
        ? drugColumns(roleOfEmail(headers["x-email"]))
        : { drugs: drugsV2(roleOfEmail(headers["x-email"])) }],
    ["GET", /^\/v1\/drugs\/to-stock-opname\/?$/, () => ({ drugs: drugsV1 })],
    ["GET", /^\/v1\/sales\/statistics$/, salesStatistics],
    ["GET", /^\/v1\/sales\/dump$/, () => dumpAnswer(dumps.sales)],
    ["POST", /^\/v1\/sales\/dump$/, (_m, _b, q) => startDump(dumps.sales, q)],
    ["DELETE", /^\/v1\/sales\/dump$/, () => stopDump(dumps.sales)],
    ["GET", /^\/v1\/sales\/returns\/dump$/, () => dumpAnswer(dumps.saleReturns)],
    ["POST", /^\/v1\/sales\/returns\/dump$/, (_m, _b, q) => startDump(dumps.saleReturns, q)],
    ["DELETE", /^\/v1\/sales\/returns\/dump$/, () => stopDump(dumps.saleReturns)],
    ["GET", /^\/v1\/procurements\/dump$/, () => dumpAnswer(dumps.procurements)],
    ["POST", /^\/v1\/procurements\/dump$/, (_m, _b, q) => startDump(dumps.procurements, q)],
    ["DELETE", /^\/v1\/procurements\/dump$/, () => stopDump(dumps.procurements)],
    // The first drug was returned once in the range; returns are null for a
    // range starting before returnsSince.
    ["GET", /^\/v1\/sales\/drugs$/, (_m, _b, q) => {
        const covered = (q.get("from") ?? ymd(now)) >= returnsSince
        return {
            drugs: drugsV1.map((drug, i) => ({
                drug,
                occurrences: 3 + i,
                totalAmount: 50000 * (i + 1),
                returnOccurrences: covered ? (i === 0 ? 1 : 0) : null,
                returnAmount: covered ? (i === 0 ? 20000 : 0) : null,
            })),
        }
    }],
    ["GET", /^\/v2\/sales\/drugs\/[^/]+\/last$/, () => table(["Tanggal", "Jumlah", "Harga"], [[ymd(daysAgo(1)), "2 Strip", "Rp 11.000"]])],
    ["GET", /^\/v2\/procurements\/drugs\/[^/]+\/last$/, () => table(["Tanggal", "Supplier", "Jumlah"], [[ymd(daysAgo(7)), "PT Sumber Sehat", "5 Box"]])],
    ["GET", /^\/v2\/sales\/invoices$/, listSaleInvoices],
    ["GET", /^\/v2\/sales\/invoices\/(.+)$/, getSaleInvoice],
    ["GET", /^\/v2\/sales\/returns$/, listSaleReturns],
    ["GET", /^\/v2\/sales\/returns\/(.+)$/, getSaleReturn],
    ["GET", /^\/v2\/procurements\/invoices$/, listProcurementInvoices],
    ["GET", /^\/v2\/procurements\/invoices\/(.+)$/, getProcurementInvoice],
    ["GET", /^\/v2\/procurements\/suppliers\/recap$/, () => table(["Supplier", "Jumlah faktur", "Total"], [["PT Sumber Sehat", "3", "Rp 1.500.000"]])],
    ["GET", /^\/v1\/procurements\/recommendations$/, () => ({
        // Like the real API, fromSupplier is omitted when it is empty.
        recommendations: drugsV1.map((drug) => ({ drug, stock: drug.stocks.join(", "), ...(drug.supplier && { fromSupplier: drug.supplier }), procurement: "2 Box", alternatives: [] })),
        computedAt: iso(now),
    })],
    ["GET", /^\/v1\/procurements\/recommendations\/status$/, () => ({ status: "IDLE" })],
    ["POST", /^\/v1\/procurements\/recommendations\/dump$/, () => ({ message: "ok" })],
    ["GET", /^\/v1\/procurements\/purchase-orders\/options$/, () => purchaseOrderOptions],
    ["GET", /^\/v1\/procurements\/purchase-orders\/creators$/, () => ({
        creators: [...new Map(purchaseOrders.map((po) => [po.createdByEmployee.id, po.createdByEmployee])).values()],
    })],
    ["GET", /^\/v1\/procurements\/purchase-orders\/item-details$/, (_m, _b, q) => itemDetails(q.get("templateId"), (q.get("codes") ?? "").split(","))],
    ["POST", /^\/v1\/procurements\/purchase-orders\/item-details\/refresh$/, (_m, body) => refreshItemDetails(body)],
    ["POST", /^\/v1\/procurements\/purchase-orders\/(\d+)\/cancel$/, (m, body) => cancelPurchaseOrder(m, body)],
    ["GET", /^\/v1\/procurements\/purchase-orders$/, (_m, _b, q) => listPurchaseOrders(q)],
    ["POST", /^\/v1\/procurements\/purchase-orders$/, (_m, body) => createPurchaseOrder(body)],
    ["GET", /^\/v1\/procurements\/purchase-orders\/(\d+)$/, (m) => {
        const po = purchaseOrders.find((p) => p.id === Number(m[1]))
        return po ?? raw(404, {}, { error: "purchase order not found" })
    }],
    ["GET", /^\/v1\/procurements\/purchase-orders\/(\d+)\/pdf$/, purchaseOrderPdf],
    ["GET", /^\/v1\/debt-payments\/debts$/, listDebts],
    ["GET", /^\/v1\/debt-payments\/bank-participants$/, () => bifastParticipants],
    ["POST", /^\/v1\/debt-payments\/preview$/, previewDebts],
    ["GET", /^\/v1\/debt-payments\/payees$/, () => debtPayees.map(payeeView)],
    ["POST", /^\/v1\/debt-payments\/payees$/, savePayee],
    ["PUT", /^\/v1\/debt-payments\/payees\/(\d+)$/, savePayee],
    ["DELETE", /^\/v1\/debt-payments\/payees\/(\d+)$/, deletePayee],
    ["GET", /^\/v1\/debt-payments\/payees\/(\d+)\/changes$/, getPayeeChanges],
    ["GET", /^\/v1\/debt-payments\/bank-accounts$/, listSupplierAccounts],
    ["GET", /^\/v1\/debt-payments\/suppliers\/(\d+)\/bank-account$/, (m) => supplierAccountResponse(Number(m[1]))],
    ["PUT", /^\/v1\/debt-payments\/suppliers\/(\d+)\/bank-account$/, putSupplierAccount],
    ["GET", /^\/v1\/debt-payments\/files\/creators$/, () => [...new Set(debtFiles.map((f) => f.createdByEmail))]],
    ["GET", /^\/v1\/debt-payments\/files$/, listDebtFiles],
    ["POST", /^\/v1\/debt-payments\/files$/, createDebtFile],
    ["GET", /^\/v1\/debt-payments\/files\/(\d+)$/, getDebtFile],
    ["GET", /^\/v1\/debt-payments\/files\/(\d+)\/download$/, downloadDebtFile],
    ["GET", /^\/v1\/procurements\/invoice-calculators$/, () => ({
        calculators: [
            { supplier: "PT Sumber Sehat", shouldRound: true, components: [{ name: "Subtotal", multiplier: 1 }, { name: "PPN", multiplier: 0.11 }] },
            { supplier: "PT Medika Jaya", shouldRound: false, components: [{ name: "Subtotal", multiplier: 1 }] },
        ],
    })],
    ["GET", /^\/v1\/stock-opnames$/, () => ({ stockOpnames: [{ vmedisId: "1", batchCode: "B001", initialQuantity: 10, realQuantity: 9, notes: "", ...stockOpname }] })],
    ["GET", /^\/v1\/stock-opnames\/compacted$/, () => ({ stockOpnames: [{ date: ymd(daysAgo(1)), ...stockOpname }] })],
    ["GET", /^\/v1\/stock-opnames\/summaries$/, () => ({ summaries: [stockOpname] })],
    ["GET", /^\/v1\/suppliers$/, () => ({ suppliers })],
    ["GET", /^\/v1\/suppliers\/dump\/status$/, () => ({ status: "IDLE" })],
    ["GET", /^\/v2\/shifts$/, () => table(["Kode", "Kasir", "Mulai", "Selesai"], [["S1", "Andi", iso(daysAgo(1)), iso(now)]])],
    ["GET", /^\/v2\/shifts\/(\d+)\/show$/, (m) => html(`<h1>Shift ${m[1]}</h1><p>Stub shift printout.</p>`)],
    ["GET", /^\/v2\/shifts\/dump\/status$/, () => ({ status: "IDLE" })],
    ["GET", /^\/v2\/vmedis\/tokens$/, () => table(["ID", "Token", "Status", "Versi"], [["1", "abc…", "ACTIVE", "V1"]])],
    ["GET", /^\/v2\/vmedis\/tokens\/refresh\/status$/, () => ({ status: "IDLE" })],
    ["GET", /^\/v2\/rejected-drugs$/, () => table(["Nama Obat", "Status", "Catatan", "Waktu Dicatat"], rejectedDrugs.map((d) => [d.drugName, resolutionLabels[d.resolution], d.resolutionNotes, stubDateTime(d.createdAt)]))],
    ["GET", /^\/v2\/rejected-drugs\/resolutions$/, () => ({ options: Object.entries(resolutionLabels).map(([value, label]) => ({ value, label })) })],
    ["GET", /^\/v2\/rejected-drugs\/form$/, () => rejectedDrugForm()],
    ["GET", /^\/v2\/rejected-drugs\/(\d+)$/, (m) => {
        const d = rejectedDrugs.find((d) => d.id === Number(m[1])) ?? rejectedDrugs[0]
        return table(undefined, [
            ["Nama Obat", d.drugName],
            ["Status", resolutionLabels[d.resolution]],
            ["Catatan", d.resolutionNotes],
            ["Dicatat Oleh", d.createdBy],
            ["Waktu Dicatat", stubDateTime(d.createdAt)],
            ["Diselesaikan Oleh", "-"],
            ["Waktu Diselesaikan", "-"],
        ])
    }],
    ["GET", /^\/v2\/rejected-drugs\/(\d+)\/form$/, (m) => rejectedDrugForm(rejectedDrugs.find((d) => d.id === Number(m[1])))],
]

// ---------------------------------------------------------------------------
// Penjualan Barang ED (apotek-hris /v1/ed-sales), kept in memory. Recent
// candidate lines are for clicking through; January 2025 is fixed, for the
// browser tests.
// ---------------------------------------------------------------------------

// On-demand dumps (vmedis /v1/{sales,sales/returns,procurements}/dump): a run "takes" 3
// seconds plus one per further day, and a stop lands a second later. Within
// a minute of a successful run over the same dates nothing starts, like the
// proxy; a run over other dates answers 409.
const newDump = () => ({ run: null, stopAt: null, lastRun: null, lastSyncedAt: new Date(now.getTime() - 9 * 60 * 1000) })
const dumps = { sales: newDump(), saleReturns: newDump(), procurements: newDump() }
const dumpDays = (from, until) => Math.round((Date.parse(until) - Date.parse(from)) / 86_400_000) + 1
const dumpStatus = (d) => {
    const run = d.run
    if (run) {
        const stopped = d.stopAt !== null && Date.now() >= d.stopAt
        const done = Date.now() - run.startedAt.getTime() >= 2000 + 1000 * dumpDays(run.from, run.until)
        if (stopped || done) {
            const finishedAt = new Date()
            d.lastRun = { id: run.id, from: run.from, until: run.until, startedAt: iso(run.startedAt), finishedAt: iso(finishedAt), outcome: stopped ? "stopped" : "succeeded" }
            if (!stopped && run.until >= jakartaDate(finishedAt)) d.lastSyncedAt = finishedAt
            d.run = null
            d.stopAt = null
        }
    }
    return {
        running: d.run !== null,
        from: d.run?.from ?? null,
        until: d.run?.until ?? null,
        startedAt: d.run ? iso(d.run.startedAt) : null,
        stopRequested: d.stopAt !== null,
        lastSyncedAt: iso(d.lastSyncedAt),
        lastRun: d.lastRun,
    }
}
const dumpAnswer = (d) => {
    const status = dumpStatus(d)
    return status.running ? raw(202, {}, status) : status
}
function startDump(d, q) {
    const today = jakartaDate(new Date())
    const from = q.get("from") || today
    const until = q.get("until") || today
    if (until < from) return raw(400, {}, { error: "invalid date range" })
    const status = dumpStatus(d)
    if (status.running) {
        const covers = status.from <= from && until <= status.until && !status.stopRequested
        return raw(covers ? 202 : 409, {}, covers ? status : { ...status, error: "another dump over other dates is running" })
    }
    const last = d.lastRun
    if (last?.outcome === "succeeded" && last.from <= from && until <= last.until && Date.now() - Date.parse(last.finishedAt) < 60_000) return status
    d.run = { id: String(Date.now()), from, until, startedAt: new Date(Math.floor(Date.now() / 1000) * 1000) }
    return raw(202, {}, dumpStatus(d))
}
function stopDump(d) {
    if (d.run && d.stopAt === null) d.stopAt = Date.now() + 1000
    return dumpAnswer(d)
}

const ED_RATE = 0.1
const monthOf = (d) => jakartaDate(d).slice(0, 7)
// n days ago, or n minutes ago when that is last month (a month's first
// days), so the recent lines, and the records made from them, stay in the
// month /ed-sales opens on.
const recentAgo = (n) => (monthOf(daysAgo(n)) === monthOf(now) ? daysAgo(n) : new Date(now.getTime() - n * 60 * 1000))
const nextMonth = (month) => {
    const [y, m] = month.split("-").map(Number)
    return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`
}
// Months whose salary is snapshotted, per employee: the month of Budi's
// recent sale and Citra's January 2025.
// Budi's February 2025 is snapshotted too, for a return after it.
const edLockedMonths = new Map([[2, [monthOf(recentAgo(2)), "2025-02"]], [3, ["2025-01"]], [1, ["2024-12"]]])
const edSalaryMonth = (employeeID, saleMonth) => {
    let month = saleMonth
    while ((edLockedMonths.get(employeeID) ?? []).includes(month)) month = nextMonth(month)
    return month
}

// Discounted sale lines, as the Vmedis proxy has them, with what came back
// of them (Retur Penjualan): returnedAmount and returnedTotal.
const edLine = (invoiceNumber, idInSale, soldAt, drugName, amount, unitPrice, discount, salesman, cashier, returnedAmount = 0, returnedTotal = 0) => ({
    invoiceNumber, idInSale, soldAt: iso(soldAt), drugCode: `ED${idInSale}${invoiceNumber.slice(-3)}`, drugName,
    batch: `B-${idInSale}${invoiceNumber.slice(-2)}`, amount, unit: "Strip", unitPrice, discount, salesman, cashier,
    returnedAmount, returnedTotal,
})
const edSaleLines = [
    edLine("INV/STUB/0001", 1, recentAgo(1), "Obat Contoh A 500 mg", 2, 20000, 10000, "Andi Sales", "kasir.andi"),
    edLine("INV/STUB/0002", 1, recentAgo(2), "Obat Contoh B Sirup", 1, 35000, 7000, "", "kasir.budi"),
    edLine("INV/STUB/0003", 2, recentAgo(3), "Obat Contoh C Salep", 3, 15000, 9000, "Sales Lama", "kasir.andi"),
    edLine("INV/STUB/0004", 1, recentAgo(4), "Obat Contoh D Tetes", 1, 50000, 25000, "Andi Sales", "kasir.andi"),
    edLine("INV/STUB/0006", 3, recentAgo(5), "Obat Contoh J Puyer", 1, 12000, 2000, "", "kasir.lama"),
    // Sold at full price: only with discounted=false.
    edLine("INV/STUB/0007", 1, recentAgo(2), "Obat Contoh K Kaplet", 2, 8000, 0, "Andi Sales", "kasir.andi"),
    edLine("INV/STUB/0005", 1, daysAgo(12), "Obat Contoh E Kapsul", 4, 10000, 8000, "Andi Sales", "kasir.andi"),
    edLine("INV/2501/0101", 1, new Date("2025-01-10T03:00:00Z"), "Obat Contoh F Tablet", 2, 15000, 6000, "Andi Sales", "kasir.andi"),
    edLine("INV/2412/0201", 1, new Date("2024-12-20T03:00:00Z"), "Obat Contoh G Krim", 1, 40000, 20000, "Andi Sales", "kasir.andi"),
    edLine("INV/2501/0301", 2, new Date("2025-01-15T07:30:00Z"), "Obat Contoh H Sirup", 1, 30000, 6000, "", "kasir.budi"),
    edLine("INV/2501/0401", 1, new Date("2025-01-08T02:00:00Z"), "Obat Contoh I Salep", 2, 25000, 10000, "Sales Lama", "kasir.andi"),
    // Returned: one in full (can't be recorded), one in part.
    edLine("INV/STUB/0008", 1, recentAgo(1), "Obat Contoh L Sirup", 1, 30000, 3000, "Andi Sales", "kasir.andi", 1, 27000),
    edLine("INV/STUB/0009", 1, recentAgo(2), "Obat Contoh M Tablet", 4, 10000, 4000, "Andi Sales", "kasir.andi", 1, 9000),
    // February 2025: Andi's line came back in part; Budi's came back after
    // his February salary was snapshotted.
    edLine("INV/2502/0501", 1, new Date("2025-02-05T03:00:00Z"), "Obat Contoh N Kapsul", 4, 10000, 4000, "Andi Sales", "kasir.andi", 1, 9000),
    edLine("INV/2502/0601", 1, new Date("2025-02-06T03:00:00Z"), "Obat Contoh O Salep", 2, 20000, 4000, "", "kasir.budi"),
]
const edBase = (l) => l.unitPrice * l.amount - l.discount
const edRecipient = (l) => {
    const by = (field, value) => employees.find((e) => (e[field] ?? "").toLowerCase() === value.trim().toLowerCase())
    if (l.salesman.trim() !== "") {
        const e = by("vmedisSalesmanName", l.salesman)
        return e ? { employee: e, source: "salesman" } : null
    }
    const e = by("vmedisCashierUsername", l.cashier)
    return e ? { employee: e, source: "cashier" } : null
}
const ref = (e) => ({ id: e.id, name: e.name })

let nextEDSaleID = 500
const edSales = []
// A fixture recorded before its month was snapshotted gives its salary month.
function recordEDSale(line, employee, source, actor, createdAt = now, salaryMonth = undefined) {
    const base = edBase(line)
    const effective = Math.max(base - line.returnedTotal, 0)
    const saleMonth = monthOf(line.soldAt)
    const record = {
        id: nextEDSaleID++, employee: ref(employee), recipientSource: source,
        invoiceNumber: line.invoiceNumber, idInSale: line.idInSale, soldAt: line.soldAt,
        saleMonth, salaryMonth: salaryMonth ?? edSalaryMonth(employee.id, saleMonth),
        drugCode: line.drugCode, drugName: line.drugName, batch: line.batch,
        amount: String(line.amount), unit: line.unit, unitPrice: String(line.unitPrice), discount: String(line.discount),
        base: String(base), bonusRate: String(ED_RATE), bonus: String(Math.ceil(effective * ED_RATE)),
        returnedAmount: String(line.returnedAmount), returnedBase: String(line.returnedTotal), effectiveBase: String(effective),
        returnsCheckedAt: iso(now), returnedAfterSnapshot: false,
        vmedisSalesman: line.salesman, vmedisCashier: line.cashier,
        createdByEmail: actor.email, createdByName: actor.name, createdAt: iso(createdAt),
        recipientChangedByEmail: null, deleted: false,
    }
    edSales.push(record)
    return record
}
const edLineByKey = (invoiceNumber, idInSale) =>
    edSaleLines.find((l) => l.invoiceNumber === invoiceNumber && l.idInSale === Number(idInSale))
const edLocked = (r) => (edLockedMonths.get(r.employee.id) ?? []).includes(r.salaryMonth)
const edView = ({ deleted: _deleted, ...r }) => ({ ...r, locked: edLocked(r) })
const edActive = () => edSales.filter((r) => !r.deleted)
const stubActor = { email: "staff@example.com", name: "Staf Contoh" }
recordEDSale(edLineByKey("INV/2501/0101", 1), employees[0], "salesman", stubActor, new Date("2025-01-10T04:00:00Z"))
// Sold in December 2024, whose salary of Andi is snapshotted: paid in January.
recordEDSale(edLineByKey("INV/2412/0201", 1), employees[0], "salesman", stubActor, new Date("2024-12-21T04:00:00Z"))
recordEDSale(edLineByKey("INV/2501/0301", 2), employees[1], "cashier", stubActor, new Date("2025-01-15T08:00:00Z"))
// Citra's January 2025 salary is snapshotted: locked.
recordEDSale(edLineByKey("INV/2501/0401", 1), employees[2], "manual", stubActor, new Date("2025-01-08T03:00:00Z"), "2025-01")
recordEDSale(edLineByKey("INV/2502/0501", 1), employees[0], "salesman", stubActor, new Date("2025-02-05T04:00:00Z"))
// Its salary was snapshotted before the return: the bonus stays as paid.
recordEDSale(edLineByKey("INV/2502/0601", 1), employees[1], "cashier", stubActor, new Date("2025-02-06T04:00:00Z"), "2025-02").returnedAfterSnapshot = true

const edError = (status, code, message, invoiceNumber) => raw(status, {}, { code, message, ...(invoiceNumber ? { invoiceNumber } : {}) })
const edActorOf = (headers) => headers["x-email"]
    ? { email: headers["x-email"], name: headers["x-name"] ? decodeURIComponent(headers["x-name"]) : headers["x-email"] }
    : null

function listEDSales(_m, _b, q) {
    const month = q.get("month") ?? currentMonth
    const records = edActive().filter((r) => r.salaryMonth === month).sort((a, b) => b.soldAt.localeCompare(a.soldAt)).map(edView)
    const byEmployee = new Map()
    for (const r of records) {
        const row = byEmployee.get(r.employee.id) ?? { employee: r.employee, lines: 0, base: 0, bonus: 0 }
        row.lines++
        row.base += Number(r.effectiveBase)
        row.bonus += Number(r.bonus)
        byEmployee.set(r.employee.id, row)
    }
    const snapshotted = employees.filter((e) => (edLockedMonths.get(e.id) ?? []).includes(month)).map((e) => e.id)
    const summary = [...byEmployee.values()]
        .sort((a, b) => a.employee.name.localeCompare(b.employee.name))
        .map((s) => ({ ...s, base: String(s.base), bonus: String(s.bonus), snapshotted: snapshotted.includes(s.employee.id) }))
    return {
        month, rate: String(ED_RATE), records, summary,
        total: { base: String(summary.reduce((t, s) => t + Number(s.base), 0)), bonus: String(summary.reduce((t, s) => t + Number(s.bonus), 0)) },
        snapshottedEmployeeIds: snapshotted,
        // March 2025 plays the proxy being down: returns couldn't be checked.
        returnsUnchecked: month === "2025-03",
    }
}

function edCandidates(_m, _b, q) {
    const from = q.get("from") ?? jakartaDate(daysAgo(6))
    const until = q.get("until") ?? jakartaDate(now)
    const days = (new Date(until) - new Date(from)) / (24 * 60 * 60 * 1000)
    if (!(days >= 0) || days > 31) return edError(400, "invalid_range", "Rentang tanggal paling lama 31 hari.")
    const term = (q.get("q") ?? "").trim().toLowerCase()
    const lines = edSaleLines
        .filter((l) => jakartaDate(l.soldAt) >= from && jakartaDate(l.soldAt) <= until)
        .filter((l) => q.get("discounted") === "false" || l.discount > 0)
        .filter((l) => term === "" || l.drugName.toLowerCase().includes(term) || l.invoiceNumber.toLowerCase().includes(term))
        .sort((a, b) => b.soldAt.localeCompare(a.soldAt))
        .map((l) => {
            const recipient = edRecipient(l)
            const saleMonth = monthOf(l.soldAt)
            return {
                ...l, amount: String(l.amount), unitPrice: String(l.unitPrice), discount: String(l.discount),
                base: String(edBase(l)), bonus: String(Math.ceil(edBase(l) * ED_RATE)),
                returnedAmount: String(l.returnedAmount), fullyReturned: l.returnedAmount >= l.amount,
                recipient: recipient ? ref(recipient.employee) : null, recipientSource: recipient?.source ?? "",
                alreadyRecorded: edActive().some((r) => r.invoiceNumber === l.invoiceNumber && r.idInSale === l.idInSale),
                saleMonth, salaryMonth: recipient ? edSalaryMonth(recipient.employee.id, saleMonth) : saleMonth,
            }
        })
    return {
        rate: String(ED_RATE), lines,
        lockedMonths: [...edLockedMonths].map(([employeeId, months]) => ({ employeeId, months })),
    }
}

// Like apotek-hris: every line is checked first, then all are saved.
function createEDSales(_m, body, _q, headers) {
    const actor = edActorOf(headers)
    if (!actor) return edError(400, "missing_email", "X-Email wajib diisi.")
    const lines = body?.lines ?? []
    if (lines.length === 0) return edError(400, "invalid_request", "Pilih minimal satu baris.")
    const planned = []
    for (const l of lines) {
        const line = edLineByKey(l.invoiceNumber, l.idInSale)
        if (!line) return edError(400, "line_not_found", "Baris penjualan tidak ditemukan.", l.invoiceNumber)
        if (edActive().some((r) => r.invoiceNumber === line.invoiceNumber && r.idInSale === line.idInSale)) {
            return edError(409, "already_recorded", `Faktur ${line.invoiceNumber} sudah dicatat.`, l.invoiceNumber)
        }
        if (line.returnedAmount >= line.amount) {
            return edError(400, "fully_returned", `Faktur ${line.invoiceNumber}: barang sudah diretur semua.`, l.invoiceNumber)
        }
        const resolved = edRecipient(line)
        if (resolved && l.employeeId) return edError(400, "recipient_resolved", "Penerima bonus sudah ditentukan dari Vmedis.", l.invoiceNumber)
        if (!resolved && !l.employeeId) return edError(400, "recipient_required", "Pilih penerima bonus.", l.invoiceNumber)
        const employee = resolved?.employee ?? employees.find((e) => e.id === l.employeeId)
        if (!employee) return edError(400, "employee_not_found", "Karyawan tidak ditemukan.", l.invoiceNumber)
        planned.push([line, employee, resolved?.source ?? "manual"])
    }
    return { records: planned.map(([line, employee, source]) => edView(recordEDSale(line, employee, source, actor))) }
}

function deleteEDSaleRoute(m, _b, _q, headers) {
    if (!edActorOf(headers)) return edError(400, "missing_email", "X-Email wajib diisi.")
    const record = edActive().find((r) => r.id === Number(m[1]))
    if (!record) return edError(404, "not_found", "Penjualan ED tidak ditemukan.")
    if (edLocked(record)) return edError(409, "snapshot_exists", "Gaji bulan ini sudah di-snapshot.")
    record.deleted = true
    return { message: "ok" }
}

function changeEDSaleRecipientRoute(m, body, _q, headers) {
    const actor = edActorOf(headers)
    if (!actor) return edError(400, "missing_email", "X-Email wajib diisi.")
    const record = edActive().find((r) => r.id === Number(m[1]))
    if (!record) return edError(404, "not_found", "Penjualan ED tidak ditemukan.")
    if (edLocked(record)) return edError(409, "snapshot_exists", "Gaji bulan ini sudah di-snapshot.")
    const employee = employees.find((e) => e.id === body?.employeeId)
    if (!employee) return edError(400, "employee_not_found", "Karyawan tidak ditemukan.")
    Object.assign(record, {
        employee: ref(employee), recipientChangedByEmail: actor.email,
        salaryMonth: edSalaryMonth(employee.id, record.saleMonth),
    })
    return edView(record)
}

// Uangkan Cuti (apotek-hris /v1/salary/leave-conversions), kept in memory.
// Every month starts from the same balances, so browser tests can each use
// their own month: Andi has 10 days and Budi 6, one of them credited after
// the month; Citra only has that one. In November 2024 Budi's salary is
// snapshotted, with 2 days converted, and Citra has converted 4 days.
const leaveType = attendanceTypes.find((t) => t.hasQuota)
const leaveMonths = new Map()
function leaveMonth(month) {
    if (!leaveMonths.has(month)) {
        const conversion = (id, employeeID, days, snapshotID) => ({
            id, employeeID, attendanceTypeID: leaveType.id, days, snapshotID, createdByName: "Admin", createdAt: iso(daysAgo(1)),
        })
        const seeded = month === "2024-11"
        leaveMonths.set(month, {
            remaining: new Map([[1, 10], [2, 6], [3, 1]]),
            snapshots: new Map(seeded ? [[2, 2]] : salarySnapshots.filter((s) => s.month === month).map((s) => [s.employeeID, s.id])),
            conversions: seeded ? [conversion(2, 3, 4, null), conversion(1, 2, 2, 2)] : [],
        })
    }
    return leaveMonths.get(month)
}
let nextLeaveConversionID = 100
const leaveRefusal = (status, error, message, employeeID) => raw(status, {}, { error, message, employeeID })

function listLeaveConversions(_m, _b, params) {
    const month = params.get("month") ?? ""
    if (!/^\d{4}-\d{2}$/.test(month) || month > currentMonth) return leaveRefusal(400, "invalid_request", "invalid month")
    const { remaining, snapshots, conversions } = leaveMonth(month)
    return {
        month,
        candidates: employees.filter((e) => e.isActive).map((e) => ({
            employeeID: e.id,
            attendanceType: { id: leaveType.id, name: leaveType.name },
            remainingDays: remaining.get(e.id) ?? 0,
            creditedAfterMonth: 1,
            convertibleDays: Math.max((remaining.get(e.id) ?? 0) - 1, 0),
            shiftFee: e.shiftFee,
            snapshotID: snapshots.get(e.id) ?? null,
        })),
        conversions,
    }
}

// Like apotek-hris: every item is checked first, then all are saved.
function createLeaveConversions(_m, body, _p, headers) {
    const state = leaveMonth(body.month)
    for (const { employeeID, days } of body.items) {
        if (state.snapshots.has(employeeID)) return leaveRefusal(409, "snapshot_exists", "sudah di-snapshot", employeeID)
        if (state.conversions.some((c) => c.employeeID === employeeID)) return leaveRefusal(409, "already_converted", "sudah diuangkan", employeeID)
        if (days > state.remaining.get(employeeID) - 1) return leaveRefusal(409, "balance_changed", "sisa cuti tidak cukup", employeeID)
    }
    const created = body.items.map(({ employeeID, attendanceTypeID, days }) => {
        state.remaining.set(employeeID, state.remaining.get(employeeID) - days)
        return { id: nextLeaveConversionID++, employeeID, attendanceTypeID, days, snapshotID: null, createdByName: edActorOf(headers).name, createdAt: iso(new Date()) }
    })
    state.conversions.unshift(...created)
    return raw(201, {}, { conversions: created })
}

function deleteLeaveConversion(m) {
    for (const state of leaveMonths.values()) {
        const i = state.conversions.findIndex((c) => c.id === Number(m[1]))
        if (i < 0) continue
        const [{ employeeID, days, snapshotID }] = state.conversions.slice(i)
        if (snapshotID !== null) return leaveRefusal(409, "snapshot_exists", "sudah di-snapshot", employeeID)
        state.conversions.splice(i, 1)
        state.remaining.set(employeeID, state.remaining.get(employeeID) + days)
        return raw(204, {}, undefined)
    }
    return leaveRefusal(404, "not_found", "penguangan cuti tidak ditemukan")
}

const hris = [
    ["GET", /^\/v1\/salary\/leave-conversions$/, listLeaveConversions],
    ["POST", /^\/v1\/salary\/leave-conversions$/, createLeaveConversions],
    ["DELETE", /^\/v1\/salary\/leave-conversions\/(\d+)$/, deleteLeaveConversion],
    ["GET", /^\/v1\/ed-sales$/, listEDSales],
    ["POST", /^\/v1\/ed-sales$/, createEDSales],
    ["GET", /^\/v1\/ed-sales\/candidates$/, edCandidates],
    ["GET", /^\/v1\/ed-sales\/vmedis-accounts$/, () => ({
        salesmen: [...new Set(edSaleLines.map((l) => l.salesman).filter(Boolean))].sort(),
        cashiers: [...new Set(edSaleLines.map((l) => l.cashier).filter(Boolean))].sort(),
    })],
    ["DELETE", /^\/v1\/ed-sales\/(\d+)$/, deleteEDSaleRoute],
    ["PUT", /^\/v1\/ed-sales\/(\d+)\/recipient$/, changeEDSaleRecipientRoute],
    ["PUT", /^\/v1\/employees\/(\d+)$/, updateEmployee],
    ["GET", /^\/v1\/employees$/, () => employees],
    ["GET", /^\/v1\/employees\/(\d+)$/, (m) => employees.find((e) => e.id === Number(m[1])) ?? employees[0]],
    ["GET", /^\/v1\/work-types$/, () => workTypes],
    ["GET", /^\/v1\/work-logs$/, listWorkLogs],
    ["POST", /^\/v1\/work-logs$/, createWorkLog],
    ["DELETE", /^\/v1\/work-logs\/(\d+)$/, deleteWorkLog],
    ["GET", /^\/v1\/work-logs\/(\d+)\/for-patient$/, (m) => html(`<h1>Laporan pekerjaan ${m[1]}</h1><p>Stub patient printout.</p>`)],
    ["GET", /^\/v1\/attendances$/, (_m, _b, q) => attendancesForMonth(q.get("month") ?? currentMonth)],
    ["GET", /^\/v1\/attendances\/types$/, () => attendanceTypes],
    ["GET", /^\/v1\/attendances\/quotas$/, () => attendanceTypes.filter((t) => t.hasQuota).map((t) => ({
        attendanceType: t,
        quotas: employees.map((e) => ({ id: e.id, employeeID: e.id, attendanceType: t, remainingQuota: 12, createdAt: iso(daysAgo(30)), updatedAt: iso(now) })),
    }))],
    ["GET", /^\/v1\/attendances\/quotas\/audit-logs$/, () => [
        { id: 1, employeeID: 1, attendanceType: attendanceTypes[1], previousQuota: 12, newQuota: 11, reason: "attendance_deduction", createdAt: iso(daysAgo(2)) },
        { id: 2, employeeID: 1, attendanceType: attendanceTypes[1], previousQuota: 11, newQuota: 12, reason: "monthly_accrual", createdAt: iso(daysAgo(2)) },
        { id: 3, employeeID: 1, attendanceType: attendanceTypes[1], previousQuota: 12, newQuota: 8, reason: "leave_conversion", createdAt: iso(daysAgo(1)) },
        { id: 4, employeeID: 1, attendanceType: attendanceTypes[1], previousQuota: 8, newQuota: 12, reason: "leave_conversion_reversal", createdAt: iso(daysAgo(1)) },
    ]],
    ["GET", /^\/v1\/salary\/snapshots$/, () => salarySnapshots.map(withJournalStatus)],
    ["GET", /^\/v1\/salary\/snapshots\/(\d+)\/journal$/, getSnapshotJournal],
    ["POST", /^\/v1\/salary\/snapshots\/(\d+)\/journal$/, postSnapshotJournal],
    ["DELETE", /^\/v1\/salary\/snapshots\/(\d+)$/, deleteSnapshot],
    ["GET", /^\/v1\/salary\/snapshots\/slips\.zip$/, salarySlipsZip],
    ["GET", /^\/v1\/salary\/snapshots\/bifast\/preview$/, bifastPreview],
    ["POST", /^\/v1\/salary\/snapshots\/bifast\.txt$/, bifastFile],
    ["GET", /^\/v1\/salary\/bank-accounts$/, () => [...bankAccounts.keys()].map(bankAccountView)],
    ["GET", /^\/v1\/salary\/bank-accounts\/(\d+)$/, getBankAccountRoute],
    ["PUT", /^\/v1\/salary\/bank-accounts\/(\d+)$/, putBankAccountRoute],
    ["DELETE", /^\/v1\/salary\/bank-accounts\/(\d+)$/, deleteBankAccountRoute],
    ["GET", /^\/v1\/salary\/bifast\/participants$/, () => bifastParticipants],
    ["GET", /^\/v1\/salary\/snapshots\/(\d+)\/pdf$/, salarySlipPdf],
    ["GET", /^\/v1\/salary\/snapshots\/(\d+)$/, (m) => withJournalStatus(salarySnapshots.find((s) => s.id === Number(m[1])) ?? salarySnapshots[0])],
    ["GET", /^\/v1\/salary\/(\d+)\/static-components$/, (m) => salaryComponents.map((c, i) => ({ id: i + 1, employeeID: Number(m[1]), ...c }))],
    ["GET", /^\/v1\/salary\/(\d{4}-\d{2})\/(\d+)\/additional-components$/, (m) => [
        { id: 1, employeeID: Number(m[2]), month: m[1], description: "Bonus", amount: "100000", multiplier: "1", total: "100000", fromEmployeeDebt: false },
        { id: 2, employeeID: Number(m[2]), month: m[1], description: "Utang kasbon", amount: "-200000", multiplier: "1", total: "-200000", fromEmployeeDebt: true },
    ]],
    // Citra's month has a snapshot.
    ["DELETE", /^\/v1\/salary\/(\d{4}-\d{2})\/3\/additional-components\/2$/, () => raw(409, {}, { message: "potongan kasbon ini sudah ada di snapshot gaji bulan tersebut, jadi tidak bisa dihapus; hapus snapshotnya dulu" })],
    ["GET", /^\/v1\/salary\/(\d{4}-\d{2})\/employee-debts$/, employeeDebtsRoute],
    ["POST", /^\/v1\/salary\/(\d{4}-\d{2})\/employee-debts$/, employeeDebtsRoute],
    ["GET", /^\/v1\/salary\/(\d{4}-\d{2})\/(\d+)\/extra-infos$/, (m) => salary(Number(m[2]), m[1]).extraInfos],
    ["GET", /^\/v1\/salary\/(\d{4}-\d{2})\/(\d+)$/, (m) => salary(Number(m[2]), m[1])],
]

// apotek-mcp's internal API (/internal/v1). Every request needs the shared
// secret and an admin, like the real one; any secret is accepted here.
const connectRequest = (id) => ({
    id,
    client: { id: "https://claude.ai/oauth/claude-code-client-metadata", name: "Claude Code", host: "claude.ai" },
    redirectUri: "http://localhost:53682/callback",
    redirectHost: "localhost:53682",
    localRedirect: true,
    requestedScopes: ["apotek.read", "apotek.write", "apotek.payroll", "apotek.explore", "offline_access"],
    payrollOffered: true,
    explorerOffered: true,
    account: { email: "admin@example.com", name: "Admin" },
    createdAt: iso(new Date(now.getTime() - 30 * 1000)),
    expiresAt: iso(new Date(now.getTime() + 10 * 60 * 1000)),
})

const connections = [
    { id: "c1", clientId: "https://claude.ai/oauth/claude-code-client-metadata", clientName: "Claude Code", adminEmail: "admin@example.com", adminName: "Admin", scopes: "apotek.read apotek.write apotek.payroll apotek.explore offline_access", createdAt: iso(daysAgo(3)), lastUsedAt: iso(daysAgo(0)), endedAt: null, endReason: "" },
    { id: "c2", clientId: "https://chatgpt.com/oauth/client.json", clientName: "ChatGPT", adminEmail: "admin@example.com", adminName: "Admin", scopes: "apotek.read offline_access", createdAt: iso(daysAgo(10)), lastUsedAt: null, endedAt: iso(daysAgo(1)), endReason: "disconnected" },
]

// Approvals: "approval-file" makes a transfer file, "approval-cancel" cancels a letter
// (its reason came from the assistant), "approval-other" was asked by another admin,
// "approval-changed" has data that changed since, "approval-done" succeeded.
const approvalBase = (id, tool, extra = {}) => ({
    id, connectionId: "c1", clientId: connections[0].clientId, clientName: "Claude Code",
    adminEmail: "admin@example.com", adminName: "Admin", tool, summary: { action: tool },
    status: "pending", createdAt: iso(new Date(now.getTime() - 2 * 60 * 1000)),
    expiresAt: iso(new Date(now.getTime() + 13 * 60 * 1000)), decidedAt: null, finishedAt: null, ...extra,
})
const approvals = [
    approvalBase("approval-file", "create_debt_payment_file"),
    approvalBase("approval-cancel", "cancel_purchase_order"),
    approvalBase("approval-other", "delete_record", { adminEmail: "admin2@example.com", adminName: "Admin Dua" }),
    approvalBase("approval-changed", "set_bank_account"),
    approvalBase("approval-done", "post_salary_journal", { status: "succeeded", decidedAt: iso(daysAgo(1)), decidedBy: "admin@example.com", finishedAt: iso(daysAgo(1)), outcome: "Jurnal gaji diposting." }),
    // Riset Vmedis: a pending call, and one Vmedis didn't confirm ("perlu dicek").
    approvalBase("approval-vmedis", "request_vmedis_call"),
    approvalBase("approval-vmedis-unknown", "request_vmedis_call", { status: "unknown", decidedAt: iso(daysAgo(1)), decidedBy: "admin@example.com", finishedAt: iso(daysAgo(1)),
        outcome: "The pharmacy's inventory service (vmedis-proxy-api) didn't confirm the change, so it may or may not have been made. Check in Vmedis before trying again.",
        outcomeLink: "https://vmedis.example/jurnal-v2" }),
]
const approvalDetails = {
    "approval-file": {
        title: "Buat file pembayaran utang", approveLabel: "Setujui dan buat file",
        fields: [{ label: "Tanggal transfer", value: "29 Des 2026" }, { label: "Total", value: "Rp 1.500.000" }],
        tables: [{ title: "Transfer", headers: ["Supplier", "Rekening", "Jumlah"], rows: [
            { cells: ["PBF Contoh", "Bank Contoh ••••1234", "Rp 1.000.000"] },
            { cells: ["PBF Lain", "Bank Contoh ••••5678 (diubah 3 hari lalu)", "Rp 500.000"], flag: true },
        ] }],
        warnings: ["Rekening PBF Lain diubah dalam 30 hari terakhir. Pastikan benar sebelum menyetujui."],
    },
    "approval-cancel": {
        title: "Batalkan surat pesanan", approveLabel: "Setujui pembatalan",
        fields: [{ label: "Nomor", value: "SP-0011" }, { label: "Supplier", value: "PBF Contoh" }, { label: "Alasan", value: "Salah supplier", fromAssistant: true }],
    },
    "approval-other": { title: "Hapus catatan kerja", approveLabel: "Setujui penghapusan", fields: [{ label: "Catatan", value: "#1, 1 Des 2026" }] },
    "approval-vmedis": {
        title: "Panggilan Vmedis: jurnal/delete", approveLabel: "Setujui dan jalankan di Vmedis",
        fields: [
            { label: "Endpoint", value: "jurnal/delete" },
            { label: "Kelas", value: "Perlu persetujuan — rule 3: reviewed", flag: true },
            { label: "Halaman Vmedis", value: "/jurnal-v2" },
            { label: "Pengguna Vmedis", value: "Akun Vmedis server (vmedis_v2.uid)" },
            { label: "Parameter jrlid", value: "7", fromAssistant: true },
        ],
        warnings: [
            "Panggilan ini berjalan langsung di Vmedis, POS yang sedang dipakai, sekali, dengan parameter persis seperti di atas. Tidak bisa dibatalkan dari sini.",
            "PERHATIAN: dari namanya, panggilan ini menghapus atau membatalkan data di Vmedis. Data yang terhapus mungkin tidak bisa dikembalikan. Pastikan ini memang yang diinginkan.",
        ],
    },
    "approval-changed": { title: "Ubah rekening bank", approveLabel: "Setujui perubahan", fields: [{ label: "Supplier", value: "PBF Contoh" }, { label: "Rekening baru", value: "Bank Contoh ••••0001", flag: true }] },
}
function showApproval(m, _b, _q, headers) {
    const a = approvals.find((x) => x.id === m[1])
    if (!a) return raw(404, {}, { error: "not_found", message: "No such approval." })
    const pending = a.status === "pending"
    const changed = a.id === "approval-changed"
    return { ...a, details: pending ? approvalDetails[a.id] : undefined, changed, canDecide: pending && !changed && a.adminEmail === headers["x-email"] }
}
function decideApproval(m, _b, _q, headers) {
    const a = approvals.find((x) => x.id === m[1])
    if (!a) return raw(404, {}, { error: "not_found", message: "No such approval." })
    if (a.adminEmail !== headers["x-email"]) return raw(403, {}, { error: "not_yours", message: "Only the admin who asked for this can decide it." })
    if (a.status !== "pending") return raw(409, {}, { error: "not_pending", message: "This approval was already decided." })
    const approve = m[2] === "approve"
    const done = { ...a, status: approve ? (a.id === "approval-changed" ? "failed" : "succeeded") : "rejected", decidedAt: iso(new Date()), decidedBy: a.adminEmail, finishedAt: iso(new Date()),
        outcome: approve ? (a.id === "approval-changed" ? "The details changed after the assistant asked, so nothing was done." : "Selesai.") : "",
        outcomeLink: approve && a.tool === "request_vmedis_call" ? "https://vmedis.example/jurnal-v2" : undefined }
    const file = approve && a.id === "approval-file"
        ? { name: "pembayaran-utang.txt", contentType: "text/plain", content: Buffer.from("contoh isi file\n").toString("base64") }
        : undefined
    return { approval: done, file }
}
const activity = [
    { id: 3, calledAt: iso(new Date(now.getTime() - 60 * 1000)), connectionId: "c1", adminEmail: "admin@example.com", clientId: connections[0].clientId, tool: "cancel_purchase_order", kind: "write", live: false, inputs: { id: 11 }, outcome: "ok", message: "approval succeeded: Surat pesanan SP-0011 dibatalkan.", durationMs: 120, traceId: "" },
    { id: 2, calledAt: iso(new Date(now.getTime() - 5 * 60 * 1000)), connectionId: "c1", adminEmail: "admin@example.com", clientId: connections[0].clientId, tool: "record_rejected_drug", kind: "write", live: false, inputs: { drugName: "Obat Contoh" }, outcome: "ok", message: "", durationMs: 80, traceId: "" },
    { id: 1, calledAt: iso(new Date(now.getTime() - 10 * 60 * 1000)), connectionId: "c1", adminEmail: "admin@example.com", clientId: connections[0].clientId, tool: "search_drugs", kind: "read", live: false, inputs: { query: "para" }, outcome: "ok", message: "", durationMs: 40, traceId: "" },
]

const mcpAdminOnly = (handler) => (m, body, q, headers) => {
    if (!headers["x-internal-secret"]) return raw(401, {}, { error: "unauthorized" })
    if (!String(headers["x-email"] ?? "").startsWith("admin@")) return raw(403, {}, { error: "not_admin", message: "Only admins can connect an assistant." })
    return handler(m, body, q, headers)
}

const mcp = [
    ["GET", /^\/internal\/v1\/server$/, mcpAdminOnly(() => ({ url: "https://mcp.example.com/mcp" }))],
    // "expired" in the ID: an expired or used request.
    ["GET", /^\/internal\/v1\/connect\/([A-Za-z0-9_-]+)$/, mcpAdminOnly((m) => m[1].includes("expired") ? raw(404, {}, { error: "expired" }) : connectRequest(m[1]))],
    ["POST", /^\/internal\/v1\/connect\/([A-Za-z0-9_-]+)$/, mcpAdminOnly((m) => ({ redirectTo: `https://mcp.example.com/authorize/${m[1]}` }))],
    ["GET", /^\/internal\/v1\/connections$/, mcpAdminOnly(() => ({ connections }))],
    ["DELETE", /^\/internal\/v1\/connections\/([A-Za-z0-9_-]+)$/, mcpAdminOnly(() => raw(204, {}, undefined))],
    ["GET", /^\/internal\/v1\/approvals$/, mcpAdminOnly(() => ({ approvals }))],
    ["GET", /^\/internal\/v1\/approvals\/([A-Za-z0-9_-]+)$/, mcpAdminOnly(showApproval)],
    ["POST", /^\/internal\/v1\/approvals\/([A-Za-z0-9_-]+)\/(approve|reject)$/, mcpAdminOnly(decideApproval)],
    ["GET", /^\/internal\/v1\/activity$/, mcpAdminOnly(() => ({ activity }))],
]

// ---------------------------------------------------------------------------
// Server
// ---------------------------------------------------------------------------

function readBody(req) {
    return new Promise((resolve) => {
        let data = ""
        req.on("data", (chunk) => (data += chunk))
        req.on("end", () => {
            try {
                resolve(data ? JSON.parse(data) : null)
            } catch {
                resolve(null)
            }
        })
    })
}

function send(res, status, body) {
    res.writeHead(status, { "Content-Type": "application/json" })
    res.end(body === undefined ? "" : JSON.stringify(body))
}

const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://stub")
    const match = url.pathname.match(/^\/(vmedis|hris|mcp)(?:\/api)?(\/.*)$/)
    const body = await readBody(req)

    if (match) {
        const [, service, path] = match
        const routes = { vmedis, hris, mcp }[service]

        for (const [method, pattern, handler] of routes) {
            const m = path.match(pattern)
            if (m && method === req.method) {
                const result = handler(m, body, url.searchParams, req.headers)
                console.log(`${result?.[RAW]?.status ?? 200} ${req.method} ${url.pathname}${url.search}`)
                if (result?.[RAW]) {
                    const { status, headers, body: rawBody } = result[RAW]
                    if (Buffer.isBuffer(rawBody)) {
                        res.writeHead(status, headers)
                        return res.end(rawBody)
                    }
                    return send(res, status, rawBody)
                }
                if (result?.[HTML]) {
                    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" })
                    return res.end(result[HTML])
                }
                return send(res, 200, result)
            }
        }

        // Accept writes so mutations in the UI don't error out.
        if (["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) {
            console.log(`200 ${req.method} ${url.pathname} (echo)`)
            return send(res, 200, { id: 999, message: "ok", ...(body ?? {}) })
        }
    }

    console.warn(`404 ${req.method} ${url.pathname}${url.search}`)
    send(res, 404, { message: "No stub for this route" })
})

server.listen(PORT, "127.0.0.1", () => {
    console.log(`Stub API listening on http://127.0.0.1:${PORT}`)
    console.log(`  VMEDIS_PROXY_URL=http://127.0.0.1:${PORT}/vmedis/api`)
    console.log(`  HRIS_PROXY_URL=http://127.0.0.1:${PORT}/hris/api`)
    console.log(`  MCP_INTERNAL_URL=http://127.0.0.1:${PORT}/mcp`)
})
