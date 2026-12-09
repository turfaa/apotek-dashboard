import { Metadata } from "next"
import { Subtitle, Title } from "@/components/typography/v2"
import { RupiahFormatProvider } from "@/lib/rupiah-format-context"
import { DebtPaymentsPageClient } from "./debt-payments-page-client"

export const metadata: Metadata = {
    title: "Pembayaran Hutang",
    description: "Buat file transfer OCBC (BI-FAST) untuk membayar hutang supplier",
}

// Everything here is fetched in the browser: the debts must be what Vmedis
// has at the moment the page is used, and reloading must not reuse them.
export default function DebtPaymentsPage(): React.ReactElement {
    return (
        <main className="p-4 md:p-10 mx-auto max-w-7xl">
            <div className="mb-6">
                <Title>Pembayaran Hutang</Title>
                <Subtitle>File transfer OCBC (BI-FAST) untuk faktur supplier yang belum lunas.</Subtitle>
            </div>
            <RupiahFormatProvider>
                <DebtPaymentsPageClient />
            </RupiahFormatProvider>
        </main>
    )
}
