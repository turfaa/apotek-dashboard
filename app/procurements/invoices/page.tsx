import React, { Suspense } from "react"
import { Metadata } from "next"
import { DateRangePicker } from "@/components/date-range-picker/date-range-picker"
import { InvoiceListFallback } from "@/components/invoice-list"
import { ProcurementInvoicesClient } from "./invoices-client"
import { PageHeader } from "@/components/page-header"

export const metadata: Metadata = {
    title: "Daftar Faktur Pembelian",
    description: "Faktur pembelian dari Vmedis beserta obat di dalamnya",
}

export default function ProcurementInvoicesPage(): React.ReactElement {
    return (
        <main className="p-4 md:p-10 mx-auto max-w-7xl">
            <PageHeader
                title="Daftar Faktur Pembelian"
                description="Semua faktur pembelian dari Vmedis, berdasarkan tanggal faktur. Klik baris untuk melihat obat di dalam faktur."
            >
                <Suspense>
                    <DateRangePicker resetParamsOnChange={["page", "invoice"]} />
                </Suspense>
            </PageHeader>

            <Suspense fallback={<InvoiceListFallback />}>
                <ProcurementInvoicesClient />
            </Suspense>
        </main>
    )
}
