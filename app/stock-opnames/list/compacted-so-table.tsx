import { getCompactedStockOpnames } from "@/lib/api/stock-opname"
import { rupiah } from "@/lib/rupiah"
import { Table } from "@/cui/components"
import { Table as TableType } from "@/cui/types"
import { NoStockOpname } from "./summary-table"
import { SearchParams } from "@/types/search-params"

export default async function CompactedStockOpnameTable({
    searchParams,
}: {
    searchParams: SearchParams
}): Promise<React.ReactElement> {
    const { from, until } = await searchParams
    const { stockOpnames } = await getCompactedStockOpnames(from, until)
    const totalHppDifference = stockOpnames.reduce(
        (total, stockOpname) => total + stockOpname.hppDifference,
        0,
    )
    const totalSalePriceDifference = stockOpnames.reduce(
        (total, stockOpname) => total + stockOpname.salePriceDifference,
        0,
    )

    const table: TableType = {
        header: ["No", "Tanggal", "Nama Obat", "Perubahan Stok", "Selisih Stok", "Selisih HPP", "Selisih Harga Jual"],
        align: ["left", "left", "left", "left", "right", "right", "right"],
        rows: stockOpnames.map((row, index) => ({
            id: String(index),
            columns: [
                index + 1,
                row.date.toLocaleDateString("id-ID"),
                row.drugName,
                changesCell(row),
                `${row.quantityDifference} ${row.unit}`,
                rupiah.format(row.hppDifference),
                rupiah.format(row.salePriceDifference),
            ],
        })),
        footer: ["Total", "", "", "", "", rupiah.format(totalHppDifference), rupiah.format(totalSalePriceDifference)],
    }

    return (
        <Table
            table={table}
            cardTitleColumn={2}
            cardValueColumn={4}
            empty={<NoStockOpname />}
        />
    )
}

function changesCell(row: {
    unit: string
    changes: { batchCode: string; initialQuantity: number; realQuantity: number }[]
}): React.ReactNode {
    return (
        <span className="flex flex-col items-start">
            {row.changes.map((change, changeIndex) => (
                <span key={changeIndex}>
                    {change.initialQuantity} {row.unit} {"->"}{" "}
                    {change.realQuantity} {row.unit} [{change.batchCode}]
                </span>
            ))}
        </span>
    )
}
