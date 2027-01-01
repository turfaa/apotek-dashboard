"use client"

import React from "react"
import { InvoiceList } from "@/components/invoice-list"

export function SaleInvoicesClient(): React.ReactElement {
    return (
        <InvoiceList
            path="/sales/invoices"
            filterIds={["payment", "shift", "cashier", "salesman"]}
            searchPlaceholder="Cari no. faktur, pasien, dokter, atau obat…"
            dump="sales"
            sortByTotal
            listName="daftar penjualan"
            detailLinks={(record) => [
                {
                    label: "Lihat Laporan Shift →",
                    href: `/shifts?from=${record.date}&until=${record.date}`,
                },
            ]}
        />
    )
}
