import { Metadata } from "next"
import { RupiahFormatProvider } from "@/lib/rupiah-format-context"
import { DebtPaymentsPageClient } from "./debt-payments-page-client"
import { PageHeader } from "@/components/page-header"

export const metadata: Metadata = {
    title: "Pembayaran Hutang",
    description: "Buat file transfer OCBC (BI-FAST) untuk membayar hutang supplier",
}

// Everything here is fetched in the browser: the debts must be what Vmedis
// has at the moment the page is used, and reloading must not reuse them.
export default function DebtPaymentsPage(): React.ReactElement {
    return (
        <main className="p-4 md:p-10 mx-auto max-w-7xl">
            <PageHeader
                title="Pembayaran Hutang"
                description="File transfer OCBC (BI-FAST) untuk faktur supplier yang belum lunas."
            />
            <RupiahFormatProvider>
                <DebtPaymentsPageClient />
            </RupiahFormatProvider>
        </main>
    )
}
