import React, { Suspense } from "react"
import { Metadata } from "next"
import { Title, Subtitle } from "@/components/typography/v2"
import { DateRangePicker } from "@/components/date-range-picker/date-range-picker"
import { InvoiceListFallback } from "@/components/invoice-list"
import { ProcurementInvoicesClient } from "./invoices-client"

export const metadata: Metadata = {
    title: "Daftar Faktur Pembelian",
    description: "Faktur pembelian dari Vmedis beserta obat di dalamnya",
}

export default function ProcurementInvoicesPage(): React.ReactElement {
    return (
        <main className="p-4 md:p-10 mx-auto max-w-7xl">
            <div className="flex flex-col gap-2 mb-6">
                <Title>Daftar Faktur Pembelian</Title>
                <Subtitle>
                    Semua faktur pembelian dari Vmedis, berdasarkan tanggal
                    faktur. Klik baris untuk melihat obat di dalam faktur.
                </Subtitle>
                <Suspense>
                    <DateRangePicker resetParamsOnChange={["page", "invoice"]} />
                </Suspense>
            </div>

            <Suspense fallback={<InvoiceListFallback />}>
                <ProcurementInvoicesClient />
            </Suspense>
        </main>
    )
}
