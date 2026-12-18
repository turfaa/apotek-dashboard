"use client"

import React from "react"
import { InvoiceList } from "@/components/invoice-list"

export function ProcurementInvoicesClient(): React.ReactElement {
    return (
        <InvoiceList
            path="/procurements/invoices"
            filterIds={["supplier", "paymentType", "account", "operator"]}
            searchPlaceholder="Cari no. faktur, supplier, atau obat…"
            dump="procurements"
            listName="daftar faktur pembelian"
            detailLinks={(_record, range) => [
                {
                    label: "Rekap supplier ini →",
                    href: `/procurements/by-supplier?from=${range.from}&until=${range.until}`,
                },
            ]}
        />
    )
}
