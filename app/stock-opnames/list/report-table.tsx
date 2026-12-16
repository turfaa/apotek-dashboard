import { Table } from "@/cui/components"
import { Table as TableType } from "@/cui/types"
import { NoStockOpname } from "./summary-table"

import { getStockOpnames } from "@/lib/api/stock-opname"
import { rupiah } from "@/lib/rupiah"
import { SearchParams } from "@/types/search-params"

export default async function StockOpnamesReportTable({
    searchParams,
}: {
    searchParams: SearchParams
}): Promise<React.ReactElement> {
    const { from, until } = await searchParams
    const { stockOpnames } = await getStockOpnames(from, until)

    const table: TableType = {
        header: ["No", "Nomor SO", "Nama Obat", "Batch", "Satuan", "Stok Sistem", "Stok Fisik", "Selisih Stok", "Selisih HPP", "Selisih Harga Jual", "Keterangan"],
        align: ["left", "left", "left", "left", "left", "right", "right", "right", "right", "right", "left"],
        rows: stockOpnames.map((row, index) => ({
            id: String(index),
            columns: [
                index + 1,
                row.vmedisId,
                row.drugName,
                row.batchCode,
                row.unit,
                row.initialQuantity.toLocaleString("id-ID"),
                row.realQuantity.toLocaleString("id-ID"),
                row.quantityDifference.toLocaleString("id-ID"),
                rupiah.format(row.hppDifference),
                rupiah.format(row.salePriceDifference),
                row.notes,
            ],
        })),
    }

    return (
        <Table
            table={table}
            cardTitleColumn={2}
            cardValueColumn={7}
            empty={<NoStockOpname />}
        />
    )
}
