"use client"

import {
    DrugPriceListResponse,
    DrugPriceRow,
    DrugStock,
    getDrugPriceList,
} from "@/lib/api/drugv2"
import { Role } from "@/lib/api/auth"
import { useHydrated } from "@/lib/use-hydrated"
import { useTf } from "@/lib/tf/hook"
import useSearch from "@/lib/search-hook"
import { cn } from "@/lib/utils"
import { Session } from "next-auth"
import { use, useEffect, useMemo, useState } from "react"
import { useDebounce } from "use-debounce"
import PriceListTableFallback from "./table-fallback"
import LastProcurementsDialog from "./last-procurements-dialog"
import LastSalesDialog from "./last-sales-dialog"
import { WHATSAPP_NUMBER, WHATSAPP_URL } from "./contact"

// The last buying and selling prices come from admin- and staff-only APIs.
const rolesAllowedToSeeLastPrices = [Role.ADMIN, Role.STAFF]
const refreshInterval = 10000 // 10 seconds

export interface PriceListTableClientProps {
    sessionPromise: Promise<Session | null>
    initialPriceListPromise: Promise<DrugPriceListResponse>
}

// Daftar Harga (FR-17): one row per drug, one line per unit, and a column per
// price the backend sends for this role. With one price column, prices sit
// next to the drug name; with more, they form a table (cards on phones).
export default function PriceListTableClient({
    sessionPromise,
    initialPriceListPromise,
}: PriceListTableClientProps): React.ReactElement {
    const session = use(sessionPromise)
    const initial = use(initialPriceListPromise)
    const ssrCompleted = useHydrated()
    const [priceList, setPriceList] = useState(initial)

    useEffect(() => {
        const interval = setInterval(async () => {
            try {
                setPriceList(await getDrugPriceList(session))
            } catch (error) {
                console.error("Failed to fetch updated drugs:", error)
            }
        }, refreshInterval)

        return () => clearInterval(interval)
    }, [session])

    const { drugs, priceColumns } = priceList
    const { query } = useSearch()
    const [debouncedQuery] = useDebounce(query, 200)

    const [drugIds, drugSearchTexts, drugById] = useMemo(
        () => [
            drugs.map((d) => d.vmedisCode),
            drugs.map((d) => d.name),
            new Map(drugs.map((d) => [d.vmedisCode, d])),
        ],
        [drugs],
    )

    const { search } = useTf(drugIds, drugSearchTexts)

    const filtered = useMemo(() => {
        if (debouncedQuery.length < 3) {
            return drugs
        }

        return search(debouncedQuery)
            .map((vmedisCode) => drugById.get(vmedisCode))
            .filter((d): d is DrugPriceRow => d !== undefined)
    }, [drugs, debouncedQuery, search, drugById])

    if (!ssrCompleted) {
        return <PriceListTableFallback />
    }

    if (filtered.length === 0) {
        return (
            <p className="py-8 text-muted-foreground">
                Obat tidak ditemukan. Coba kata lain, atau tanyakan lewat{" "}
                <a
                    href={WHATSAPP_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium text-link hover:underline"
                >
                    WhatsApp {WHATSAPP_NUMBER}
                </a>
                .
            </p>
        )
    }

    const lastPrices = rolesAllowedToSeeLastPrices.includes(
        session?.user?.role ?? Role.GUEST,
    )
        ? (drug: DrugPriceRow) => (
            <div className="flex gap-4 print:hidden">
                <LastProcurementsDialog
                    drugCode={drug.vmedisCode}
                    drugName={drug.name}
                    session={session}
                />
                <LastSalesDialog
                    drugCode={drug.vmedisCode}
                    drugName={drug.name}
                    session={session}
                />
            </div>
        )
        : undefined

    if (priceColumns.length <= 1) {
        return <PriceRows drugs={filtered} lastPrices={lastPrices} />
    }

    return (
        <>
            <div className="hidden md:block print:block">
                <PriceTable
                    drugs={filtered}
                    priceColumns={priceColumns}
                    lastPrices={lastPrices}
                />
            </div>
            <div className="md:hidden print:hidden">
                <PriceCards
                    drugs={filtered}
                    priceColumns={priceColumns}
                    lastPrices={lastPrices}
                />
            </div>
        </>
    )
}

interface LayoutProps {
    drugs: DrugPriceRow[]
    lastPrices?: (drug: DrugPriceRow) => React.ReactNode
}

interface ColumnsLayoutProps extends LayoutProps {
    priceColumns: string[]
}

const cell = "px-3.5 py-3 align-top border-b"
const headCell =
    "h-10 px-3.5 font-medium text-muted-foreground bg-muted/50 border-b"

function PriceTable({
    drugs,
    priceColumns,
    lastPrices,
}: ColumnsLayoutProps): React.ReactElement {
    return (
        <div className="overflow-x-auto rounded-xl border">
            <table className="w-full border-separate border-spacing-0 text-sm [&_tbody_tr:last-child>*]:border-b-0">
                <thead>
                    <tr>
                        <th scope="col" className={cn(headCell, "text-left")}>
                            Obat
                        </th>
                        <th scope="col" className={cn(headCell, "text-left")}>
                            Satuan
                        </th>
                        {priceColumns.map((title) => (
                            <th
                                key={title}
                                scope="col"
                                className={cn(headCell, "text-right")}
                            >
                                {title}
                            </th>
                        ))}
                        <th scope="col" className={cn(headCell, "text-left")}>
                            Sisa stok
                        </th>
                        {lastPrices && (
                            <th
                                scope="col"
                                className={cn(headCell, "text-left print:hidden")}
                            >
                                Terakhir
                            </th>
                        )}
                    </tr>
                </thead>
                <tbody>
                    {drugs.map((drug) => (
                        <tr key={drug.vmedisCode}>
                            <th
                                scope="row"
                                className={cn(cell, "text-left font-semibold")}
                            >
                                {drug.name}
                                <Details drug={drug} />
                            </th>
                            <td className={cell}>
                                <Lines>
                                    {drug.prices.map((p) => (
                                        <UnitName key={p.unit} {...p} />
                                    ))}
                                </Lines>
                            </td>
                            {priceColumns.map((title, i) => (
                                <td
                                    key={title}
                                    className={cn(
                                        cell,
                                        "text-right",
                                        i === 0 && "font-semibold",
                                    )}
                                >
                                    <Lines>
                                        {drug.prices.map((p) => (
                                            <span key={p.unit}>
                                                {p.values[i]}
                                            </span>
                                        ))}
                                    </Lines>
                                </td>
                            ))}
                            <td className={cell}>
                                <Stock stock={drug.stock} />
                            </td>
                            {lastPrices && (
                                <td className={cn(cell, "print:hidden")}>
                                    {lastPrices(drug)}
                                </td>
                            )}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    )
}

function PriceCards({
    drugs,
    priceColumns,
    lastPrices,
}: ColumnsLayoutProps): React.ReactElement {
    return (
        <ul className="flex flex-col gap-3">
            {drugs.map((drug) => (
                <li
                    key={drug.vmedisCode}
                    className="flex flex-col gap-3 rounded-xl border p-4 text-sm"
                >
                    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                        <h2 className="font-semibold">
                            {drug.name}
                            <Details drug={drug} />
                        </h2>
                        <Stock stock={drug.stock} labelled />
                    </div>
                    {drug.prices.map((p) => (
                        <dl key={p.unit} className="flex flex-col gap-1">
                            <dt>
                                <UnitName {...p} />
                            </dt>
                            {priceColumns.map((title, i) => (
                                <dd
                                    key={title}
                                    className="flex justify-between gap-4 tabular-nums"
                                >
                                    <span className="text-muted-foreground">
                                        {title}
                                    </span>
                                    <span
                                        className={cn(
                                            i === 0 && "font-semibold",
                                        )}
                                    >
                                        {p.values[i]}
                                    </span>
                                </dd>
                            ))}
                        </dl>
                    ))}
                    {lastPrices?.(drug)}
                </li>
            ))}
        </ul>
    )
}

// One price column: the prices sit next to the drug name, at every width.
function PriceRows({ drugs, lastPrices }: LayoutProps): React.ReactElement {
    return (
        <ul className="divide-y rounded-xl border text-sm">
            {drugs.map((drug) => (
                <li
                    key={drug.vmedisCode}
                    className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2 p-4"
                >
                    <div className="flex min-w-0 flex-col gap-1">
                        <h2 className="text-base font-semibold">
                            {drug.name}
                            <Details drug={drug} />
                        </h2>
                        <Stock stock={drug.stock} labelled />
                        {lastPrices?.(drug)}
                    </div>
                    <Lines className="text-right">
                        {drug.prices.map((p) => (
                            <span key={p.unit}>
                                <span className="font-semibold">
                                    {p.values[0]}
                                </span>{" "}
                                <span className="text-muted-foreground">
                                    / {p.unit}
                                    {p.unitDetail && ` (${p.unitDetail})`}
                                </span>
                            </span>
                        ))}
                    </Lines>
                </li>
            ))}
        </ul>
    )
}

function Lines({
    children,
    className,
}: {
    children: React.ReactNode
    className?: string
}): React.ReactElement {
    return (
        <div
            className={cn(
                "flex flex-col gap-1 whitespace-nowrap tabular-nums",
                className,
            )}
        >
            {children}
        </div>
    )
}

function UnitName({
    unit,
    unitDetail,
}: {
    unit: string
    unitDetail: string
}): React.ReactElement {
    return (
        <span>
            {unit}{" "}
            {unitDetail && (
                <span className="text-muted-foreground">{unitDetail}</span>
            )}
        </span>
    )
}

// The table's column says what this is; cards and rows need the label.
function Stock({
    stock,
    labelled = false,
}: {
    stock: DrugStock
    labelled?: boolean
}): React.ReactElement {
    if (stock.tone === "danger") {
        return (
            <span className="font-semibold text-destructive">{stock.text}</span>
        )
    }

    return <span>{labelled ? `Sisa stok ${stock.text}` : stock.text}</span>
}

// What the backend adds for this role, e.g. Stok Minimum and the Vmedis code.
function Details({ drug }: { drug: DrugPriceRow }): React.ReactNode {
    if (drug.details.length === 0) {
        return null
    }

    return (
        <span className="mt-1 flex flex-col text-xs font-normal text-muted-foreground">
            {drug.details.map((d) => (
                <span key={d.label}>
                    {d.label}: {d.value}
                </span>
            ))}
        </span>
    )
}
