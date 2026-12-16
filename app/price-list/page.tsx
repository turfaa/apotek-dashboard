import { Card } from "@/components/ui/card"
import { Text } from "@/components/typography"
import { Suspense } from "react"
import SearchButton from "@/components/search-button"
import PriceListTableFallback from "./table-fallback"
import PriceListTable from "./table-client"
import { Metadata } from "next"
import Link from "next/link"
import { auth } from "@/lib/auth"
import { getDrugs } from "@/lib/api/drugv2"
import { PageHeader } from "@/components/page-header"

export const metadata: Metadata = {
    title: "Daftar Harga",
}

export default function PriceList(): React.ReactElement {
    const sessionPromise = auth()
    const drugsPromise = sessionPromise
        .then((session) => getDrugs(session))
        .then((response) => response.drugs)

    return (
        <main className="p-4 md:p-10 mx-auto max-w-7xl">
            <PageHeader title="Daftar Harga Obat" />

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <SearchButton />

                <div className="justify-self-end">
                    <Text>
                        Hubungi{" "}
                        <Link
                            href="https://wa.me/6281223556554"
                            target="_blank"
                        >
                            081223556554
                        </Link>{" "}
                        untuk mendapatkan harga partai/medis.
                    </Text>
                </div>
            </div>

            <Card className="mt-4 p-6">
                <Suspense fallback={<PriceListTableFallback />}>
                    <PriceListTable
                        sessionPromise={sessionPromise}
                        initialDrugsPromise={drugsPromise}
                    />
                </Suspense>
            </Card>
        </main>
    )
}
