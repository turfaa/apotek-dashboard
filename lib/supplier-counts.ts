import type { SupplierCount } from "@/components/supplier-filter"

// The supplier filter's value, kept in the URL, for items with no supplier.
export const NO_SUPPLIER = "-"

// Suppliers are often typed by hand, so "PT Medika Jaya " and
// "pt medika jaya" are the same supplier.
function supplierKey(supplier: string): string {
    const key = supplier.trim().toLowerCase()
    return key === "" || key === NO_SUPPLIER ? NO_SUPPLIER : key
}

export function sameSupplier(a: string, b: string): boolean {
    return supplierKey(a) === supplierKey(b)
}

export function supplierLabel(value: string): string {
    return supplierKey(value) === NO_SUPPLIER ? "Tanpa supplier" : value.trim()
}

// How many items each supplier has, sorted by name, with items that have no
// supplier last. The chosen supplier stays in the list with 0 when nothing
// of it is left (e.g. after a search), so it can still be seen and cleared.
export function countSuppliers(
    itemSuppliers: string[],
    selected: string | null,
): SupplierCount[] {
    const counts = new Map<string, SupplierCount>()
    const add = (supplier: string, count: number) => {
        const key = supplierKey(supplier)
        const existing = counts.get(key)
        if (existing) {
            existing.count += count
            return
        }
        const value = key === NO_SUPPLIER ? NO_SUPPLIER : supplier.trim()
        counts.set(key, { value, label: supplierLabel(value), count })
    }

    for (const supplier of itemSuppliers) add(supplier, 1)
    if (selected !== null) add(selected, 0)

    return [...counts.values()].sort((a, b) => {
        if (a.value === NO_SUPPLIER) return 1
        if (b.value === NO_SUPPLIER) return -1
        return a.label.localeCompare(b.label, "id")
    })
}
