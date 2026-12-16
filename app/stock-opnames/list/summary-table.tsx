"use client"

import { Table } from "@/cui/components"
import { Table as TableType } from "@/cui/types"
import { EmptyState } from "@/components/empty-state"
import { rupiah } from "@/lib/rupiah"
import { useMemo, use } from "react"
import { useDebounce } from "use-debounce"
import useSearch from "@/lib/search-hook"
import { useTf } from "@/lib/tf/hook"

export interface StockOpnameSummaryTableProps {
    summariesPromise: Promise<
        {
            drugName: string
            drugCode: string
            unit: string
            changes: {
                batchCode: string
                initialQuantity: number
                realQuantity: number
            }[]
            quantityDifference: number
            hppDifference: number
            salePriceDifference: number
        }[]
    >
}

export default function StockOpnameSummaryTable({
    summariesPromise,
}: StockOpnameSummaryTableProps): React.ReactElement {
    const { query } = useSearch()
    const [debouncedQuery] = useDebounce(query, 300)
    const summaries = use(summariesPromise)

    const [drugIds, drugSearchTexts, drugById] = useMemo(() => {
        return [
            summaries.map((d) => d.drugCode),
            summaries.map((d) => d.drugName),
            new Map(summaries.map((d) => [d.drugCode, d])),
        ]
    }, [summaries])

    const { search } = useTf(drugIds, drugSearchTexts)

    const filteredSummaries = useMemo(() => {
        if (debouncedQuery.length < 3) {
            return summaries
        }

        return search(debouncedQuery).map((drugCode) =>
            drugById.get(drugCode),
        ) as typeof summaries
    }, [summaries, debouncedQuery, search, drugById])

    const totalHppDifference = filteredSummaries.reduce(
        (total, stockOpname) => total + stockOpname.hppDifference,
        0,
    )
    const totalSalePriceDifference = filteredSummaries.reduce(
        (total, stockOpname) => total + stockOpname.salePriceDifference,
        0,
    )

    const table: TableType = {
        header: ["No", "Nama Obat", "Perubahan Stok", "Selisih Stok", "Selisih HPP", "Selisih Harga Jual"],
        align: ["left", "left", "left", "right", "right", "right"],
        rows: filteredSummaries.map((row, index) => ({
            id: row.drugCode || String(index),
            columns: [
                index + 1,
                row.drugName,
                changesCell(row),
                `${row.quantityDifference} ${row.unit}`,
                rupiah.format(row.hppDifference),
                rupiah.format(row.salePriceDifference),
            ],
        })),
        footer: ["Total", "", "", "", rupiah.format(totalHppDifference), rupiah.format(totalSalePriceDifference)],
    }

    return (
        <Table
            table={table}
            cardValueColumn={3}
            empty={<NoStockOpname searching={debouncedQuery.length >= 3} />}
        />
    )
}

export function NoStockOpname({ searching }: { searching?: boolean }): React.ReactElement {
    return (
        <EmptyState
            title={searching ? "Tidak ada obat yang cocok" : "Tidak ada stok opname pada rentang ini"}
            description={searching ? "Ubah pencarian, atau pilih rentang tanggal lain." : "Pilih rentang tanggal lain."}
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
