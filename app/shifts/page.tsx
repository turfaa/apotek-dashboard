import { Metadata } from "next"
import { Suspense } from "react"
import ShiftsTable, { ShiftsTableFallback } from "./table"
import FetchLatestButton from "./fetch-latest-button"
import FetchingAlert from "./fetching-alert"
import { SearchParams } from "@/types/search-params"
import { DateRangePicker } from "@/components/date-range-picker/date-range-picker"
import { PageHeader } from "@/components/page-header"

export const metadata: Metadata = {
    title: "Laporan Shift",
}

export interface ShiftsProps {
    searchParams: SearchParams
}

export default async function Shifts(
    props: ShiftsProps,
): Promise<React.ReactElement> {
    return (
        <main className="p-4 md:p-10 mx-auto max-w-7xl">
            <PageHeader
                title="Laporan Shift"
                description="Shift kasir dari Vmedis pada rentang tanggal yang dipilih."
            >
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <DateRangePicker />
                    <FetchLatestButton />
                </div>
            </PageHeader>

            <FetchingAlert />

            <div className="mt-4 md:rounded-md md:border">
                <Suspense fallback={<ShiftsTableFallback />}>
                    <ShiftsTable searchParams={props.searchParams} />
                </Suspense>
            </div>
        </main>
    )
}
