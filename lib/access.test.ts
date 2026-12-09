import { test } from "node:test"
import assert from "node:assert/strict"
import { Role } from "./api/auth"
import { apiTargetPath, findApiRule, isApiAllowed, isPageAllowed } from "./access"

const nonAdmins = [Role.STAFF, Role.RESELLER, Role.GUEST]

test("invoice list pages are ADMIN only inside the ADMIN_STAFF trees", () => {
    for (const path of ["/sales/invoices", "/procurements/invoices"]) {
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
