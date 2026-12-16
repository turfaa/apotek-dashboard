import { Suspense } from "react"
import { Metadata } from "next"
import SearchButton from "@/components/search-button"
import { PageHeader } from "@/components/page-header"
import { auth } from "@/lib/auth"
import { getDrugPriceList } from "@/lib/api/drugv2"
import PriceListTableFallback from "./table-fallback"
import PriceListTable from "./table-client"
import { WHATSAPP_NUMBER, WHATSAPP_URL } from "./contact"

export const metadata: Metadata = {
    title: "Daftar Harga",
}

export default function PriceList(): React.ReactElement {
    const sessionPromise = auth()
    const priceListPromise = sessionPromise.then((session) =>
        getDrugPriceList(session),
    )

    return (
        <main className="p-4 md:p-10 mx-auto max-w-7xl">
            <PageHeader
                title="Daftar Harga"
                description="Harga dan stok obat dari Vmedis."
            >
                <div className="flex flex-col gap-3 print:hidden">
                    <SearchButton
                        placeholder="Cari nama obat"
                        className="max-w-md"
                    />
                    <p className="text-sm text-muted-foreground">
                        Untuk harga partai atau medis,{" "}
                        <a
                            href={WHATSAPP_URL}
                            target="_blank"
                            rel="noreferrer"
                            className="font-medium text-link hover:underline"
                        >
                            WhatsApp {WHATSAPP_NUMBER}
                        </a>
                        .
                    </p>
                </div>
            </PageHeader>

            <Suspense fallback={<PriceListTableFallback />}>
                <PriceListTable
                    sessionPromise={sessionPromise}
                    initialPriceListPromise={priceListPromise}
                />
            </Suspense>
        </main>
    )
}
