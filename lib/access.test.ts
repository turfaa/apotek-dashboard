import { test } from "node:test"
import assert from "node:assert/strict"
import { Role } from "./api/auth"
import { apiTargetPath, findApiRule, isApiAllowed, isPageAllowed } from "./access"

const nonAdmins = [Role.STAFF, Role.RESELLER, Role.GUEST]

test("invoice list pages are ADMIN only inside the ADMIN_STAFF trees", () => {
    for (const path of ["/sales/invoices", "/sales/returns", "/procurements/invoices"]) {
        assert.equal(isPageAllowed(path, Role.ADMIN), true, path)
        for (const role of nonAdmins) {
            assert.equal(isPageAllowed(path, role), false, `${path} as ${role}`)
        }
    }

    // Their neighbours stay open to STAFF.
    assert.equal(isPageAllowed("/sales/by-drug", Role.STAFF), true)
    assert.equal(isPageAllowed("/procurements/by-supplier", Role.STAFF), true)
})

test("invoice APIs are ADMIN only and reach the v2 endpoints", () => {
    const cases = [
        ["/api/sales/invoices", "/v2/sales/invoices"],
        ["/api/sales/invoices/PJ2612090001", "/v2/sales/invoices/PJ2612090001"],
        ["/api/sales/returns", "/v2/sales/returns"],
        ["/api/sales/returns/31", "/v2/sales/returns/31"],
        ["/api/procurements/invoices", "/v2/procurements/invoices"],
        ["/api/procurements/invoices/INV%2F12%2F1", "/v2/procurements/invoices/INV%2F12%2F1"],
    ]

    for (const [path, target] of cases) {
        const rule = findApiRule(path)
        assert.ok(rule, path)
        assert.equal(apiTargetPath(rule, path), target)
        assert.equal(isApiAllowed(path, "GET", Role.ADMIN), true, path)
        for (const role of nonAdmins) {
            assert.equal(isApiAllowed(path, "GET", role), false, `${path} as ${role}`)
        }
    }

    // The per-drug sales endpoint next to it stays open to STAFF.
    assert.equal(isApiAllowed("/api/sales/drugs/PCT500/last", "GET", Role.STAFF), true)
})

test("ADMIN and STAFF can re-sync today's sales; others can't", () => {
    const rule = findApiRule("/api/sales/dump")
    assert.ok(rule)
    assert.equal(rule.backend, "vmedis")
    assert.equal(apiTargetPath(rule, "/api/sales/dump"), "/v1/sales/dump")
    for (const role of [Role.ADMIN, Role.STAFF]) {
        assert.equal(isApiAllowed("/api/sales/dump", "POST", role), true, role)
        assert.equal(isApiAllowed("/api/sales/dump", "GET", role), true, role)
    }
    for (const role of [Role.RESELLER, Role.GUEST]) {
        assert.equal(isApiAllowed("/api/sales/dump", "POST", role), false, role)
        assert.equal(isApiAllowed("/api/sales/dump", "GET", role), false, role)
    }
})

test("only ADMIN dumps the procurements of Daftar Faktur Pembelian", () => {
    const rule = findApiRule("/api/procurements/dump")
    assert.ok(rule)
    assert.equal(apiTargetPath(rule, "/api/procurements/dump"), "/v1/procurements/dump")
    for (const method of ["GET", "POST", "DELETE"]) {
        assert.equal(isApiAllowed("/api/procurements/dump", method, Role.ADMIN), true, method)
        for (const role of [Role.STAFF, Role.RESELLER, Role.GUEST]) {
            assert.equal(isApiAllowed("/api/procurements/dump", method, role), false, `${role} ${method}`)
        }
    }
    for (const role of [Role.ADMIN, Role.STAFF]) {
        assert.equal(isApiAllowed("/api/sales/dump", "DELETE", role), true, role)
    }
})

test("Penjualan Barang ED: ADMIN and STAFF use it; only ADMIN changes a recipient", () => {
    for (const role of [Role.ADMIN, Role.STAFF]) {
        assert.equal(isPageAllowed("/ed-sales", role), true, role)
        assert.equal(isApiAllowed("/api/ed-sales", "GET", role), true, role)
        assert.equal(isApiAllowed("/api/ed-sales", "POST", role), true, role)
        assert.equal(isApiAllowed("/api/ed-sales/candidates", "GET", role), true, role)
        assert.equal(isApiAllowed("/api/ed-sales/12", "DELETE", role), true, role)
    }
    for (const role of [Role.RESELLER, Role.GUEST]) {
        assert.equal(isPageAllowed("/ed-sales", role), false, role)
        assert.equal(isApiAllowed("/api/ed-sales", "GET", role), false, role)
    }

    assert.equal(isApiAllowed("/api/ed-sales/12/recipient", "PUT", Role.ADMIN), true)
    for (const role of nonAdmins) {
        for (const path of [
            "/api/ed-sales/12/recipient",
            "/api/ed-sales//12/recipient",
            "/api/ed-sales/12//recipient",
            "/api/ed-sales/12/recipient/",
        ]) {
            assert.equal(isApiAllowed(path, "PUT", role), false, `${path} as ${role}`)
        }
        assert.equal(isApiAllowed("/api/ed-sales/vmedis-accounts", "GET", role), false, role)
    }

    const recipient = findApiRule("/api/ed-sales/12/recipient")!
    assert.equal(apiTargetPath(recipient, "/api/ed-sales/12/recipient"), "/v1/ed-sales/12/recipient")
    assert.equal(apiTargetPath(recipient, "/api/ed-sales//12/recipient/"), "/v1/ed-sales/12/recipient/")
    const list = findApiRule("/api/ed-sales/candidates")!
    assert.equal(apiTargetPath(list, "/api/ed-sales/candidates"), "/v1/ed-sales/candidates")
})

test("Asisten AI: only admins open the page and the API; anyone reaches the connect page", () => {
    assert.equal(isPageAllowed("/assistant", Role.ADMIN), true)
    for (const role of [Role.STAFF, Role.RESELLER, Role.GUEST]) {
        assert.equal(isPageAllowed("/assistant", role), false)
        // The connect page explains the denial itself.
        assert.equal(isPageAllowed("/assistant/connect", role), true)
        assert.equal(isApiAllowed("/api/assistant/connect/abc", "GET", role), false)
        assert.equal(isApiAllowed("/api/assistant/connect/abc", "POST", role), false)
        assert.equal(isApiAllowed("/api/assistant/connections/abc", "DELETE", role), false)
        // So does the approval page; deciding and the activity log are admins' only.
        assert.equal(isPageAllowed("/assistant/approvals/abc", role), true)
        assert.equal(isPageAllowed("/assistant/activity", role), false)
        assert.equal(isApiAllowed("/api/assistant/approvals/abc", "GET", role), false)
        assert.equal(isApiAllowed("/api/assistant/approvals/abc/approve", "POST", role), false)
        assert.equal(isApiAllowed("/api/assistant/activity", "GET", role), false)
    }
    assert.equal(isPageAllowed("/assistant/activity", Role.ADMIN), true)
    assert.equal(isApiAllowed("/api/assistant/approvals/abc/approve", "POST", Role.ADMIN), true)
    // Nothing else under /assistant is open.
    assert.equal(isPageAllowed("/assistant/other", Role.GUEST), false)
    assert.equal(isPageAllowed("/assistant/approvals", Role.GUEST), false)

    const rule = findApiRule("/api/assistant/connections/abc")
    assert.ok(rule)
    assert.equal(rule.backend, "mcp")
    assert.equal(apiTargetPath(rule, "/api/assistant/connections/abc"), "/internal/v1/connections/abc")
    assert.equal(isApiAllowed("/api/assistant/connect/abc", "POST", Role.ADMIN), true)
})

test("only ADMIN can dump sale returns, and the dump wins over the list", () => {
    const rule = findApiRule("/api/sales/returns/dump")
    assert.ok(rule)
    assert.equal(apiTargetPath(rule, "/api/sales/returns/dump"), "/v1/sales/returns/dump")
    for (const method of ["GET", "POST", "DELETE"]) {
        assert.equal(isApiAllowed("/api/sales/returns/dump", method, Role.ADMIN), true, method)
        for (const role of nonAdmins) {
            assert.equal(isApiAllowed("/api/sales/returns/dump", method, role), false, `${method} as ${role}`)
        }
    }
})
