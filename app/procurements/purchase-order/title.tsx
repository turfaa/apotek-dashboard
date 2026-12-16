"use client"

import { Skeleton } from "@/components/ui/skeleton"
import { usePurchaseOrders } from "@/lib/api/hooks"
import { usePrintMode } from "@/lib/print-mode"
import { useHydrated } from "@/lib/use-hydrated"
import { useState } from "react"
import { supplierLabel } from "@/lib/supplier-counts"
import { useFilteredPurchaseOrders } from "./use-filtered-purchase-orders"

// On screen the page is Buat Pesanan; the printout keeps its old heading,
// with the date it was printed.
export default function PurchaseOrderTitle(): React.ReactElement {
    const [today] = useState(() => new Date())
    const { isPrintMode } = usePrintMode()

    if (!isPrintMode) return <>Buat Pesanan</>
    return <>Pesanan Apotek Aulia Farma ({today.toLocaleDateString("id-ID")})</>
}

// Below the title: when the recommendations were computed, or in the
// printout, who the order is for.
export function PurchaseOrderSubtitle(): React.ReactElement | null {
    const hydrated = useHydrated()
    const { isPrintMode } = usePrintMode()
    const { computedAt, isLoading, error } = usePurchaseOrders()
    const { query, supplier } = useFilteredPurchaseOrders()

    if (isPrintMode) {
        const recipient = supplier !== null ? supplierLabel(supplier) : query
        return recipient ? (
            <p className="text-sm text-muted-foreground">Kepada: {recipient}</p>
        ) : null
    }

    if (!hydrated || isLoading) return <Skeleton className="h-5 w-[240px]" />
    if (error || computedAt === undefined) return null

    return (
        <p className="text-sm text-muted-foreground">
            Rekomendasi dihitung pada {computedAt.toLocaleString("id-ID")}
        </p>
    )
}
