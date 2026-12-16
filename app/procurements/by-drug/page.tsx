import React, { Suspense } from "react"
import { Metadata } from "next"
import DrugSelector from "@/components/drug-selector"
import LastDrugProcurementsTable, {
    LastDrugProcurementsTableFallback,
} from "./table"
import { SearchParams } from "@/types/search-params"
import { PageHeader } from "@/components/page-header"

export const metadata: Metadata = {
    title: "Harga Beli Terakhir",
}

export default async function LastDrugProcurements(props: {
    searchParams: SearchParams
}): Promise<React.ReactElement> {
    return (
        <main className="p-4 md:p-10 mx-auto max-w-7xl">
            <PageHeader
                title="Harga Beli Terakhir"
                description="Pembelian terakhir obat yang dipilih."
            >
                <DrugSelector />
            </PageHeader>

            <div className="md:rounded-md md:border">
                <Suspense fallback={<LastDrugProcurementsTableFallback />}>
                    <LastDrugProcurementsTable
                        searchParams={props.searchParams}
                    />
                </Suspense>
            </div>
        </main>
    )
}
