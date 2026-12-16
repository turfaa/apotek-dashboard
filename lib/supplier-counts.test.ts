import { test } from "node:test"
import assert from "node:assert/strict"
import {
    NO_SUPPLIER,
    countSuppliers,
    sameSupplier,
    supplierLabel,
} from "./supplier-counts"

test("counts suppliers by name, ignoring case and spaces", () => {
    assert.deepEqual(
        countSuppliers(["PT Beta", "PT Alfa", "pt beta ", "PT Alfa"], null),
        [
            { value: "PT Alfa", label: "PT Alfa", count: 2 },
            { value: "PT Beta", label: "PT Beta", count: 2 },
        ],
    )
})

test("items with no supplier are counted last as Tanpa supplier", () => {
    assert.deepEqual(countSuppliers(["", "PT Zeta", "  "], null), [
        { value: "PT Zeta", label: "PT Zeta", count: 1 },
        { value: NO_SUPPLIER, label: "Tanpa supplier", count: 2 },
    ])
})

test("the chosen supplier stays listed when it has no items", () => {
    assert.deepEqual(countSuppliers(["PT Alfa"], "PT Gamma"), [
        { value: "PT Alfa", label: "PT Alfa", count: 1 },
        { value: "PT Gamma", label: "PT Gamma", count: 0 },
    ])
    assert.equal(countSuppliers(["PT Alfa"], "pt alfa")[0].count, 1)
})

test("sameSupplier and supplierLabel treat blank as no supplier", () => {
    assert.ok(sameSupplier(" PT Alfa", "pt alfa"))
    assert.ok(sameSupplier("", NO_SUPPLIER))
    assert.ok(!sameSupplier("PT Alfa", "PT Beta"))
    assert.equal(supplierLabel(NO_SUPPLIER), "Tanpa supplier")
})
