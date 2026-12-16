import DrugsTable from "./table"
import DrugsToStockOpnameTableFallback from "./table-fallback"
import { DrugsToStockOpnameMode } from "@/lib/api/drugs-to-stock-opname"
import DatePicker from "@/components/date-picker"
import { TabsContent } from "@/components/ui/tabs"
import { Metadata } from "next"
import { Suspense } from "react"
import TabGroup from "@/components/tab-group"
import { ReaderIcon, BackpackIcon } from "@radix-ui/react-icons"
import { SearchParams } from "@/types/search-params"
import { PageHeader } from "@/components/page-header"

export const metadata: Metadata = {
    title: "Harus Stok Opname",
}

export default function DrugsToStockOpname({
    searchParams,
}: {
    searchParams: SearchParams
}): React.ReactElement {
    return (
        <main className="p-4 md:p-10 mx-auto max-w-7xl">
            <PageHeader
                title="Harus Stok Opname"
                description="Obat yang perlu dihitung stoknya pada tanggal yang dipilih."
            >
                <DatePicker />
            </PageHeader>

            <TabGroup
                tabLabels={[
                    {
                        tag: "sales-based",
                        label: "Berdasarkan Penjualan",
                        icon: <BackpackIcon className="h-4 w-4" />,
                    },
                    {
                        tag: "conservative",
                        label: "Berdasarkan Semua Obat",
                        icon: <ReaderIcon className="h-4 w-4" />,
                    },
                ]}
            >
                <TabsContent value="sales-based">
                    <div className="mt-4 md:rounded-md md:border">
                        <Suspense
                            fallback={<DrugsToStockOpnameTableFallback />}
                        >
                            <DrugsTable
                                mode={DrugsToStockOpnameMode.SalesBased}
                                searchParams={searchParams}
                            />
                        </Suspense>
                    </div>
                </TabsContent>

                <TabsContent value="conservative">
                    <div className="mt-4 md:rounded-md md:border">
                        <Suspense
                            fallback={<DrugsToStockOpnameTableFallback />}
                        >
                            <DrugsTable
                                mode={DrugsToStockOpnameMode.Conservative}
                                searchParams={searchParams}
                            />
                        </Suspense>
                    </div>
                </TabsContent>
            </TabGroup>
        </main>
    )
}
