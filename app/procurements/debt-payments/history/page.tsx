import { Metadata } from "next"
import { Subtitle, Title } from "@/components/typography/v2"
import { RupiahFormatProvider } from "@/lib/rupiah-format-context"
import { DebtPaymentHistoryClient } from "./history-page-client"

export const metadata: Metadata = {
    title: "Riwayat File Pembayaran Hutang",
    description: "File transfer OCBC (BI-FAST) pembayaran hutang supplier yang pernah dibuat",
}

export default function DebtPaymentHistoryPage(): React.ReactElement {
    return (
        <main className="p-4 md:p-10 mx-auto max-w-7xl">
            <div className="mb-6">
                <Title>Riwayat File Pembayaran Hutang</Title>
                <Subtitle>Setiap file tersimpan dan bisa diunduh ulang persis sama.</Subtitle>
            </div>
            <RupiahFormatProvider>
                <DebtPaymentHistoryClient />
            </RupiahFormatProvider>
        </main>
    )
}
