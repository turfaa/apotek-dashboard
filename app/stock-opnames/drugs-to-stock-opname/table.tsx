import {
    DrugsToStockOpnameMode,
    getDrugsToStockOpname,
} from "@/lib/api/drugs-to-stock-opname"
import { Table } from "@/cui/components"
import { Table as TableType } from "@/cui/types"
import { EmptyState } from "@/components/empty-state"
import { SearchParams } from "@/types/search-params"

export interface DrugsTableProps {
    searchParams: SearchParams
    mode?: DrugsToStockOpnameMode
}

export default async function DrugsTable({
    searchParams,
    mode,
}: DrugsTableProps): Promise<React.ReactElement> {
    const { date } = await searchParams
    const { drugs } = await getDrugsToStockOpname(date, mode)

    const table: TableType = {
        header: ["No", "Nama Obat", "Stok Sistem"],
        align: ["left", "left", "right"],
        rows: drugs.map((drug, index) => ({
            id: drug.vmedisCode || String(index),
            columns: [
                index + 1,
                drug.name,
                drug.stocks.length == 0 ? "-" : drug.stocks.join(" "),
            ],
        })),
    }

    return (
        <Table
            table={table}
            empty={
                <EmptyState
                    title="Tidak ada obat yang harus stok opname"
                    description="Pilih tanggal lain, atau lihat tab Berdasarkan Semua Obat."
                />
            }
        />
    )
}
