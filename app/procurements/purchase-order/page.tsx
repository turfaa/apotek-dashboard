import GenerateButton from "@/app/procurements/purchase-order/generate-button"
import GeneratingAlert from "@/app/procurements/purchase-order/generating-alert"
import NewDrugButton from "@/app/procurements/purchase-order/new-drug-button"
import PurchaseOrderLetterButton from "@/app/procurements/purchase-order/purchase-order-letter-button"
import RefreshButton from "@/app/procurements/purchase-order/refresh-button"
import PurchaseOrderTable from "@/app/procurements/purchase-order/table"
import PurchaseOrderTitle, {
    PurchaseOrderSubtitle,
} from "@/app/procurements/purchase-order/title"
import PurchaseOrderSupplierFilter from "@/app/procurements/purchase-order/supplier-filter"
import { PageHeader } from "@/components/page-header"
import SearchButton from "@/components/search-button"
import moment from "moment/moment"
import { Metadata } from "next"
import { Card, CardContent } from "@/components/ui/card"
import { NO_SUPPLIER } from "@/lib/supplier-counts"
import { SearchParams } from "@/types/search-params"
import { auth } from "@/lib/auth"
import { getPurchaseOrderLetterEmployees } from "@/lib/api/purchase-order-letter"

interface PurchaseOrderProps {
    searchParams: SearchParams
}

export async function generateMetadata(
    props: PurchaseOrderProps,
): Promise<Metadata> {
    const { query, supplier, print } = await props.searchParams

    // The printout's file name: the date and who the order is for.
    const recipient = supplier && supplier !== NO_SUPPLIER ? supplier : query
    let title
    if (print === "true") {
        title = {
            absolute: `${moment().format("YYYY-MM-DD")}${recipient ? ` - ${recipient}` : ""}`,
        }
    } else {
        title = "Buat Pesanan"
    }

    return {
        title: title,
        description: "Daftar pesanan obat",
    }
}

export default function PurchaseOrder() {
    // Read on the server, so only employee ids and names reach the browser.
    // Null when HRIS can't be read; the dialog says so.
    const employeesPromise = auth()
        .then((session) => getPurchaseOrderLetterEmployees(session))
        .catch((error: unknown) => {
            console.error("Failed to load employees from HRIS", error)
            return null
        })

    return (
        <main className="p-4 md:p-10 mx-auto">
            <PageHeader
                title={<PurchaseOrderTitle />}
                print={false}
                actions={
                    <>
                        <RefreshButton />
                        <GenerateButton />
                        <NewDrugButton />
                        <PurchaseOrderLetterButton
                            employeesPromise={employeesPromise}
                        />
                    </>
                }
            >
                <PurchaseOrderSubtitle />
                <div className="flex flex-col gap-3 print:hidden">
                    <SearchButton
                        placeholder="Cari obat atau pabrik"
                        className="md:max-w-md"
                    />
                    <PurchaseOrderSupplierFilter />
                </div>
            </PageHeader>

            <GeneratingAlert />

            <Card className="mt-4 print:border-0 print:shadow-none">
                <CardContent className="p-2 md:p-4 print:p-0">
                    <PurchaseOrderTable />
                </CardContent>
            </Card>
        </main>
    )
}
