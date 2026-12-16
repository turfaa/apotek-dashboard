import { Metadata } from "next"
import { RupiahFormatProvider } from "@/lib/rupiah-format-context"
import { DebtPaymentHistoryClient } from "./history-page-client"
import { PageHeader } from "@/components/page-header"

export const metadata: Metadata = {
    title: "Riwayat File Pembayaran Hutang",
    description: "File transfer OCBC (BI-FAST) pembayaran hutang supplier yang pernah dibuat",
}

export default function DebtPaymentHistoryPage(): React.ReactElement {
    return (
        <main className="p-4 md:p-10 mx-auto max-w-7xl">
            <PageHeader
                title="Riwayat File Pembayaran Hutang"
                description="Setiap file tersimpan dan bisa diunduh ulang persis sama."
                back={{ href: "/procurements/debt-payments", label: "Pembayaran Hutang" }}
            />
            <RupiahFormatProvider>
                <DebtPaymentHistoryClient />
            </RupiahFormatProvider>
        </main>
    )
}
