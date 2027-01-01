"use client"

import { SoldDrug } from "@/lib/api/sold-drug"
import { rupiah } from "@/lib/rupiah"
import { Table } from "@/cui/components"
import { Table as TableType } from "@/cui/types"
import { EmptyState } from "@/components/empty-state"
import { useMemo, use } from "react"
import { useDebounce } from "use-debounce"
import useSearch from "@/lib/search-hook"
import { useTf } from "@/lib/tf/hook"

export interface SoldDrugsTableProps {
    drugsPromise: Promise<SoldDrug[]>
}

export default function SoldDrugsTable({
    drugsPromise,
}: SoldDrugsTableProps): React.ReactElement {
    const { query } = useSearch()
    const [debouncedQuery] = useDebounce(query, 300)
    const drugs = use(drugsPromise)

    const [drugIds, drugSearchTexts, drugById] = useMemo(() => {
        return [
            drugs.map((d) => d.drug.vmedisCode),
            drugs.map((d) => d.drug.name),
            new Map(drugs.map((d) => [d.drug.vmedisCode, d])),
        ]
    }, [drugs])

    const { search } = useTf(drugIds, drugSearchTexts)

    const filteredDrugs = useMemo(() => {
        if (debouncedQuery.length < 3) {
            return drugs
        }

        return search(debouncedQuery).map((vmedisCode) =>
            drugById.get(vmedisCode),
        ) as SoldDrug[]
    }, [drugs, debouncedQuery, search, drugById])

    const totalPrice = filteredDrugs.reduce(
        (total, drug) => total + drug.totalAmount,
        0,
    )
    // Returns are unknown for a range starting before 2026 (all null then).
    const returnsKnown = drugs.some((d) => d.returnOccurrences != null)
    const totalReturned = filteredDrugs.reduce(
        (total, drug) => total + (drug.returnAmount ?? 0),
        0,
    )

    const table: TableType = {
        header: [
            "No",
            "Nama Obat",
            "Pabrik",
            "Terjual",
            "Total Harga",
            "Retur",
            "Nilai Retur",
            "Total Bersih",
        ],
        align: ["left", "left", "left", "right", "right", "right", "right", "right"],
        rows: filteredDrugs.map((drug, index) => ({
            id: drug.drug.vmedisCode || String(index),
            columns: [
                index + 1,
                drug.drug.name,
                drug.drug.manufacturer,
                timesText(drug.occurrences),
                rupiah.format(drug.totalAmount),
                drug.returnOccurrences == null
                    ? "—"
                    : timesText(drug.returnOccurrences),
                drug.returnAmount == null
                    ? "—"
                    : deduction(drug.returnAmount),
                drug.returnAmount == null
                    ? "—"
                    : rupiah.format(drug.totalAmount - drug.returnAmount),
            ],
        })),
        footer: [
            "Total",
            "",
            "",
            "",
            rupiah.format(totalPrice),
            "",
            returnsKnown ? deduction(totalReturned) : "—",
            returnsKnown ? rupiah.format(totalPrice - totalReturned) : "—",
        ],
    }

    return (
        <Table
            table={table}
            empty={
                <EmptyState
                    title={
                        debouncedQuery.length >= 3
                            ? "Tidak ada obat yang cocok"
                            : "Tidak ada obat terjual pada rentang ini"
                    }
                    description={
                        debouncedQuery.length >= 3
                            ? "Ubah pencarian, atau pilih rentang tanggal lain."
                            : "Pilih rentang tanggal lain."
                    }
                />
            }
        />
    )
}

function timesText(n: number): string {
    return `${n.toLocaleString("id-ID")} Kali`
}

// A returned value, shown as a deduction.
function deduction(value: number): string {
    return rupiah.format(value === 0 ? 0 : -value)
}
