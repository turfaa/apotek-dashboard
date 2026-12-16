import React, { Suspense } from "react"
import { Metadata } from "next"
import DateRangePicker from "@/components/date-range-picker"
import { SearchParams } from "@/types/search-params"
import { PageHeader } from "@/components/page-header"
import SupplierProcurementRecapsTable, {
    SupplierProcurementRecapsTableFallback,
} from "./table"

export const metadata: Metadata = {
    title: "Rekap per Supplier",
    description: "Total pembelian per supplier berdasarkan tanggal faktur",
}

export default function SupplierProcurementRecaps(props: {
    searchParams: SearchParams
}): React.ReactElement {
    return (
        <main className="p-4 md:p-10 mx-auto max-w-7xl">
            <PageHeader
                title="Rekap per Supplier"
                description="Total pembelian per supplier berdasarkan tanggal faktur, diurutkan dari yang terbesar."
            >
                <DateRangePicker />
            </PageHeader>

            <div className="md:rounded-md md:border">
                <Suspense fallback={<SupplierProcurementRecapsTableFallback />}>
                    <SupplierProcurementRecapsTable
                        searchParams={props.searchParams}
                    />
                </Suspense>
            </div>
        </main>
    )
}
