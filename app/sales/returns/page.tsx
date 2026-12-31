import React, { Suspense } from "react"
import { Metadata } from "next"
import { DateRangePicker } from "@/components/date-range-picker/date-range-picker"
import { InvoiceListFallback } from "@/components/invoice-list"
import { SaleReturnsClient } from "./returns-client"
import { PageHeader } from "@/components/page-header"

export const metadata: Metadata = {
    title: "Retur Penjualan",
    description: "Retur penjualan dari Vmedis beserta obat yang dikembalikan",
}

export default function SaleReturnsPage(): React.ReactElement {
    return (
        <main className="p-4 md:p-10 mx-auto max-w-7xl">
            <PageHeader
                title="Retur Penjualan"
                description="Retur penjualan dari Vmedis, menurut tanggal returnya. Klik baris untuk melihat obat yang dikembalikan dan faktur asalnya."
            >
                <Suspense>
                    <DateRangePicker resetParamsOnChange={["page", "invoice"]} />
                </Suspense>
            </PageHeader>

            <Suspense fallback={<InvoiceListFallback />}>
                <SaleReturnsClient />
            </Suspense>
        </main>
    )
}
