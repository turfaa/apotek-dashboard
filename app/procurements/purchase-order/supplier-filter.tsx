"use client"

import { SupplierFilter } from "@/components/supplier-filter"
import { usePrintMode } from "@/lib/print-mode"
import { useHydrated } from "@/lib/use-hydrated"
import { useFilteredPurchaseOrders } from "./use-filtered-purchase-orders"

export default function PurchaseOrderSupplierFilter(): React.ReactElement | null {
    const hydrated = useHydrated()
    const { isPrintMode } = usePrintMode()
    const { suppliers, totalCount, supplier, setSupplier, isLoading } =
        useFilteredPurchaseOrders()

    if (isPrintMode || !hydrated || isLoading) return null
    if (totalCount === 0 && supplier === null) return null

    return (
        <SupplierFilter
            suppliers={suppliers}
            total={totalCount}
            value={supplier}
            onChange={setSupplier}
        />
    )
}
