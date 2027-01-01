import SoldDrugsTable from "@/app/sold-drugs/table"
import DateRangePicker from "@/components/date-range-picker"
import { Metadata } from "next"
import { Suspense } from "react"
import SoldDrugsTableFallback from "./table-fallback"
import { SearchParams } from "@/types/search-params"
import SearchButton from "@/components/search-button"
import { getSoldDrugs } from "@/lib/api/sold-drug"
import { PageHeader } from "@/components/page-header"

export const metadata: Metadata = {
    title: "Obat Terjual",
}

export default function SoldDrugs(props: {
    searchParams: SearchParams
}): React.ReactElement {
    const drugsPromise = props.searchParams
        .then((params) => getSoldDrugs(params.from, params.until))
        .then((response) => response.drugs)

    return (
        <main className="p-4 md:p-10 mx-auto max-w-7xl">
            <PageHeader
                title="Obat Terjual"
                description="Obat yang terjual pada rentang tanggal yang dipilih, dan yang diretur pada rentang itu (kapan pun dijualnya)."
            >
                <DateRangePicker />
            </PageHeader>

            <SearchButton />

            <div className="mt-4 md:rounded-md md:border">
                <Suspense fallback={<SoldDrugsTableFallback />}>
                    <SoldDrugsTable drugsPromise={drugsPromise} />
                </Suspense>
            </div>
        </main>
    )
}
