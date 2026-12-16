import ClientSide from "@/app/statistics/client"
import DateRangePicker from "@/components/date-range-picker"
import { Metadata } from "next"
import { PageHeader } from "@/components/page-header"

export const metadata: Metadata = {
    title: "Ringkasan Penjualan",
}

export default function Statistics(): React.ReactElement {
    return (
        <main className="p-4 md:p-10 mx-auto max-w-7xl">
            <PageHeader
                title="Ringkasan Penjualan"
                description="Penjualan pada rentang tanggal yang dipilih."
            >
                <DateRangePicker />
            </PageHeader>

            <ClientSide />
        </main>
    )
}
