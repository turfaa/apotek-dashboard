"use client"

import React from "react"
import { InvoiceList } from "@/components/invoice-list"

export function SaleReturnsClient(): React.ReactElement {
    return (
        <InvoiceList
            path="/sales/returns"
            filterIds={["payment", "shift", "cashier"]}
            searchPlaceholder="Cari no. faktur, no. retur, pasien, atau obat…"
            dump="sale-returns"
            listName="retur penjualan"
            noun="retur"
            titleFromRecord
            detailLinks={(record) => [
                {
                    label: "Lihat Laporan Shift →",
                    href: `/shifts?from=${record.date}&until=${record.date}`,
                },
            ]}
        />
    )
}
