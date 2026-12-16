import React, { Suspense } from "react"
import { Metadata } from "next"
import DrugSelector from "@/components/drug-selector"
import LastDrugSalesTable, { LastDrugSalesTableFallback } from "./table"
import { SearchParams } from "@/types/search-params"
import { PageHeader } from "@/components/page-header"

export const metadata: Metadata = {
    title: "Harga Jual Terakhir",
}

export default async function LastDrugSales(props: {
    searchParams: SearchParams
}): Promise<React.ReactElement> {
    return (
        <main className="p-4 md:p-10 mx-auto max-w-7xl">
            <PageHeader
                title="Harga Jual Terakhir"
                description="Penjualan terakhir obat yang dipilih."
            >
                <DrugSelector />
            </PageHeader>

            <div className="md:rounded-md md:border">
                <Suspense fallback={<LastDrugSalesTableFallback />}>
                    <LastDrugSalesTable searchParams={props.searchParams} />
                </Suspense>
            </div>
        </main>
    )
}
