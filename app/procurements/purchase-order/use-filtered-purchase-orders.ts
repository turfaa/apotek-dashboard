"use client"

import { usePurchaseOrders } from "@/lib/api/hooks"
import { ProcurementRecommendation } from "@/lib/api/procurement-recommendation"
import useSearch from "@/lib/search-hook"
import { useQueryState } from "nuqs"
import { SupplierCount } from "@/components/supplier-filter"
import { countSuppliers, sameSupplier } from "@/lib/supplier-counts"

export interface Row {
    vmedisCode: string
    name: string
    manufacturer: string
    minimumStock: string
    stock: string
    alternatives?: string[]
    procurement: string
    supplier: string

    raw: ProcurementRecommendation
}

export interface FilteredPurchaseOrders {
    // The rows the Buat Pesanan table shows: filtered by the search query and
    // the supplier, sorted by name, with the current edits.
    rows: Row[]
    query: string
    // The chosen supplier filter, or null for every supplier.
    supplier: string | null
    setSupplier: (supplier: string | null) => void
    // Every supplier among the rows that match the search query, by name.
    // Values are kept in the URL: the supplier as typed, or NO_SUPPLIER.
    suppliers: SupplierCount[]
    // Rows that match the search query, whatever their supplier.
    totalCount: number
    isLoading: boolean
    error?: Error
}

// The table and the Buat Surat Pesanan dialog both read their rows from here,
// so the letter always has exactly the rows on screen.
export function useFilteredPurchaseOrders(): FilteredPurchaseOrders {
    const { data, isLoading, error } = usePurchaseOrders()
    const { query } = useSearch()
    const [supplier, setSupplier] = useQueryState("supplier")

    const lowerQuery = query.toLowerCase()
    const matching: Row[] = Object.values(data || {})
        .map((procurement: ProcurementRecommendation) => ({
            vmedisCode: procurement.drug.vmedisCode,
            name: procurement.drug.name,
            manufacturer: procurement.drug.manufacturer,
            minimumStock: procurement.drug.minimumStock,
            stock: procurement.stock,
            alternatives: procurement.alternatives,
            procurement: procurement.procurement,
            supplier: procurement.fromSupplier ?? "",
            raw: procurement,
        }))
        .filter((row: Row) =>
            (row.vmedisCode + row.name + row.manufacturer + row.supplier)
                .toLowerCase()
                .includes(lowerQuery),
        )
        .sort((a, b) => a.name.localeCompare(b.name))

    const suppliers = countSuppliers(
        matching.map((row) => row.supplier),
        supplier,
    )
    const rows =
        supplier === null
            ? matching
            : matching.filter((row) => sameSupplier(row.supplier, supplier))

    return {
        rows,
        query,
        supplier,
        setSupplier: (next) => setSupplier(next),
        suppliers,
        totalCount: matching.length,
        isLoading,
        error,
    }
}

// Rows added with Tambah Obat get a random code, so their code is not a
// Vmedis code. They are marked isManual; rows added before that mark existed
// are recognised by having no units, no manufacturer and no stock, which a
// Vmedis drug in the recommendations always has.
export function isVmedisDrug(row: Row): boolean {
    const { isManual, drug, stock } = row.raw
    if (isManual) return false

    const looksManual =
        drug.units.length === 0 && !drug.manufacturer && !stock.trim()
    return !looksManual
}
