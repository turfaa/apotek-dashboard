import { FilteredList, RecordDetail } from "@/cui/types"
import { fetchAPI } from "./base"

/**
 * The invoice lists of the dashboard, by their v2 path under the backend:
 * the sale invoices (Daftar Penjualan), the sale returns (Retur Penjualan;
 * a return's id is its Vmedis id, not a number) and the procurement invoices
 * (Daftar Faktur Pembelian). All are ADMIN only.
 */
export type InvoiceListPath =
    | "/sales/invoices"
    | "/sales/returns"
    | "/procurements/invoices"

export async function getInvoices(
    path: InvoiceListPath,
    query: URLSearchParams,
): Promise<FilteredList> {
    return fetchAPI("GET", `${path}?${query.toString()}`, null, undefined, {
        version: "v2",
    })
}

export class InvoiceNotFoundError extends Error {}

export async function getInvoice(
    path: InvoiceListPath,
    invoiceNumber: string,
): Promise<RecordDetail> {
    // fetchAPI throws on any error status; this endpoint has a meaningful
    // 404 (deleted in Vmedis), so tell it apart.
    const url = `/api${path}/${encodeURIComponent(invoiceNumber)}`
    const res = await fetch(url, { headers: { "Content-Type": "application/json" } })

    if (res.status === 404) {
        throw new InvoiceNotFoundError(`Invoice ${invoiceNumber} not found`)
    }
    if (!res.ok) {
        throw new Error(
            `An error occurred while fetching the data: ${res.statusText} (${url})`,
        )
    }

    return await res.json()
}
