"use client"

import { usePurchaseOrders } from "@/lib/api/hooks"
import { ProcurementRecommendation } from "@/lib/api/procurement-recommendation"
import { usePrintMode } from "@/lib/print-mode"
import {
    Row,
    isVmedisDrug,
    useFilteredPurchaseOrders,
} from "@/app/procurements/purchase-order/use-filtered-purchase-orders"
import { ExclamationTriangleIcon } from "@radix-ui/react-icons"
import { Trash2 } from "lucide-react"
import { useHydrated } from "@/lib/use-hydrated"
import { useState } from "react"
import {
    Table,
    TableHeader,
    TableBody,
    TableCell,
    TableHead,
    TableRow,
} from "@/components/ui/table"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { WrappingInput } from "@/components/wrapping-input"
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert"
import Loading from "@/components/loading"
import { cn } from "@/lib/utils"

type Edit = (row: Row, field: EditableField, value: string) => void
type EditableField = "name" | "procurement" | "supplier"

const applyEdit: Record<
    EditableField,
    (p: ProcurementRecommendation, value: string) => ProcurementRecommendation
> = {
    name: (p, value) => ({ ...p, drug: { ...p.drug, name: value } }),
    procurement: (p, value) => ({ ...p, procurement: value }),
    supplier: (p, value) => ({ ...p, fromSupplier: value }),
}

export default function PurchaseOrderTable(): React.ReactElement {
    const ssrCompleted = useHydrated()
    const { data, setData, deleteData } = usePurchaseOrders()
    const { rows, isLoading, error } = useFilteredPurchaseOrders()
    const { isPrintMode } = usePrintMode()

    if (isLoading || !ssrCompleted) return <Loading />

    if (error)
        return (
            <Alert variant="destructive">
                <ExclamationTriangleIcon className="w-4 h-4" />
                <AlertTitle>Terjadi Kesalahan</AlertTitle>
                <AlertDescription>{error.message}</AlertDescription>
            </Alert>
        )

    if (rows.length === 0) {
        const hasDrafts = Object.keys(data ?? {}).length > 0
        return (
            <p className="py-10 text-center text-muted-foreground">
                {hasDrafts
                    ? "Tidak ada obat yang cocok. Ubah pencarian atau pilih supplier lain."
                    : "Belum ada pesanan. Tekan Buat Rekomendasi atau Tambah Obat."}
            </p>
        )
    }

    const edit: Edit = (row, field, value) =>
        setData(row.vmedisCode, applyEdit[field](row.raw, value))
    const remove = (row: Row) => deleteData(row.vmedisCode)

    if (isPrintMode) return <PrintTable rows={rows} />

    return (
        <>
            <div className="hidden md:block">
                <ScreenTable rows={rows} edit={edit} remove={remove} />
            </div>
            <ol className="flex flex-col gap-3 md:hidden">
                {rows.map((row, index) => (
                    <OrderCard
                        key={row.vmedisCode}
                        row={row}
                        index={index}
                        edit={edit}
                        remove={remove}
                    />
                ))}
            </ol>
        </>
    )
}

type ColumnKey = "no" | "drug" | "stock" | "alternatives" | "procurement" | "supplier"

interface ScreenColumn {
    key: ColumnKey
    title: string
    className?: string
    cellClassName?: string
    cell: (row: Row, index: number, edit: Edit) => React.ReactNode
}

const screenColumns: ScreenColumn[] = [
    {
        key: "no",
        title: "No.",
        className: "w-10",
        cellClassName: "pt-4 tabular-nums text-muted-foreground",
        cell: (_row, index) => index + 1,
    },
    {
        key: "drug",
        title: "Obat",
        className: "min-w-56",
        cell: (row, _index, edit) => (
            <>
                <EditableText row={row} field="name" label="Nama obat" edit={edit} />
                <DrugMeta row={row} className="mt-1 px-1" />
            </>
        ),
    },
    {
        key: "stock",
        title: "Stok",
        cellClassName: "pt-4",
        cell: (row) => <Stock row={row} />,
    },
    {
        key: "alternatives",
        title: "Alternatif",
        cellClassName: "pt-4 text-sm",
        cell: (row) =>
            alternatives(row) || <span className="text-muted-foreground">-</span>,
    },
    {
        key: "procurement",
        title: "Jumlah",
        className: "w-32",
        cell: (row, _index, edit) => (
            <EditableText row={row} field="procurement" label="Jumlah" edit={edit} />
        ),
    },
    {
        key: "supplier",
        title: "Supplier",
        className: "min-w-40",
        cell: (row, _index, edit) => (
            <EditableText row={row} field="supplier" label="Supplier" edit={edit} />
        ),
    },
]

// Clicking a column's header hides that column, as before the redesign;
// "Tampilkan semua kolom" brings them back. Hidden columns reset on reload.
function ScreenTable({
    rows,
    edit,
    remove,
}: {
    rows: Row[]
    edit: Edit
    remove: (row: Row) => void
}): React.ReactElement {
    const [hidden, setHidden] = useState<ColumnKey[]>([])
    const columns = screenColumns.filter((c) => !hidden.includes(c.key))

    return (
        <div className="flex flex-col gap-2">
            {hidden.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                    <span>
                        Kolom disembunyikan:{" "}
                        {screenColumns
                            .filter((c) => hidden.includes(c.key))
                            .map((c) => c.title)
                            .join(", ")}
                    </span>
                    <Button variant="link" size="sm" className="h-auto p-0 text-link" onClick={() => setHidden([])}>
                        Tampilkan semua kolom
                    </Button>
                </div>
            )}
            <Table>
                <TableHeader>
                    <TableRow>
                        {columns.map((column) => (
                            <TableHead key={column.key} className={column.className}>
                                <button
                                    type="button"
                                    title="Klik untuk menyembunyikan kolom ini"
                                    aria-label={`Sembunyikan kolom ${column.title}`}
                                    className="rounded-sm hover:text-foreground hover:line-through focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                    onClick={() => setHidden([...hidden, column.key])}
                                >
                                    {column.title}
                                </button>
                            </TableHead>
                        ))}
                        <TableHead className="w-10">
                            <span className="sr-only">Hapus</span>
                        </TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {rows.map((row, index) => (
                        <TableRow key={row.vmedisCode} className="align-top">
                            {columns.map((column) => (
                                <TableCell key={column.key} className={column.cellClassName}>
                                    {column.cell(row, index, edit)}
                                </TableCell>
                            ))}
                            <TableCell>
                                <DeleteButton row={row} remove={remove} />
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </div>
    )
}

function OrderCard({
    row,
    index,
    edit,
    remove,
}: {
    row: Row
    index: number
    edit: Edit
    remove: (row: Row) => void
}): React.ReactElement {
    return (
        <li className="rounded-lg border p-3">
            <div className="flex items-start gap-2">
                <span className="pt-2 text-sm tabular-nums text-muted-foreground">
                    {index + 1}.
                </span>
                <div className="flex-1">
                    <EditableText
                        row={row}
                        field="name"
                        label="Nama obat"
                        edit={edit}
                    />
                    <DrugMeta row={row} className="mt-1 px-1" />
                </div>
                <DeleteButton row={row} remove={remove} />
            </div>

            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                <dt className="text-muted-foreground">Stok</dt>
                <dd>
                    <Stock row={row} />
                </dd>
                {alternatives(row) && (
                    <>
                        <dt className="text-muted-foreground">Alternatif</dt>
                        <dd>{alternatives(row)}</dd>
                    </>
                )}
            </dl>

            <div className="mt-3 flex flex-col gap-2">
                <EditableText
                    row={row}
                    field="procurement"
                    label="Jumlah"
                    edit={edit}
                    showLabel
                />
                <EditableText
                    row={row}
                    field="supplier"
                    label="Supplier"
                    edit={edit}
                    showLabel
                />
            </div>
        </li>
    )
}

// Printed orders keep the old layout: No., the drug and how much to order.
function PrintTable({ rows }: { rows: Row[] }): React.ReactElement {
    return (
        <Table>
            <TableHeader>
                <TableRow>
                    <TableHead>No.</TableHead>
                    <TableHead>Nama Obat</TableHead>
                    <TableHead>Jumlah</TableHead>
                </TableRow>
            </TableHeader>
            <TableBody>
                {rows.map((row, index) => (
                    <TableRow key={row.vmedisCode}>
                        <TableCell>{index + 1}</TableCell>
                        <TableCell>{row.name}</TableCell>
                        <TableCell>{row.procurement}</TableCell>
                    </TableRow>
                ))}
            </TableBody>
        </Table>
    )
}

function EditableText({
    row,
    field,
    label,
    edit,
    showLabel,
}: {
    row: Row
    field: EditableField
    label: string
    edit: Edit
    showLabel?: boolean
}): React.ReactElement {
    // Names can be long, so they wrap; an amount stays on one line.
    const Field = field === "procurement" ? Input : WrappingInput
    const input = (
        <Field
            value={row[field]}
            aria-label={showLabel ? undefined : `${label} ${row.name}`}
            onChange={(e: { target: { value: string } }) =>
                edit(row, field, e.target.value)
            }
        />
    )

    if (!showLabel) return input
    return (
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
            {label}
            {input}
        </label>
    )
}

function DrugMeta({
    row,
    className,
}: {
    row: Row
    className?: string
}): React.ReactElement | null {
    const parts = [isVmedisDrug(row) ? row.vmedisCode : "", row.manufacturer]
        .map((p) => p.trim())
        .filter(Boolean)
    if (parts.length === 0) return null

    return (
        <p className={cn("text-xs text-muted-foreground", className)}>
            {parts.join(" · ")}
        </p>
    )
}

function Stock({ row }: { row: Row }): React.ReactElement {
    const empty = !/[1-9]/.test(row.stock)
    return (
        <div className="text-sm">
            <span className={cn(empty && "font-medium text-destructive")}>
                {row.stock.trim() || "0"}
            </span>
            {row.minimumStock.trim() && (
                <span className="block text-xs text-muted-foreground">
                    min. {row.minimumStock}
                </span>
            )}
        </div>
    )
}

function DeleteButton({
    row,
    remove,
}: {
    row: Row
    remove: (row: Row) => void
}): React.ReactElement {
    return (
        <Button
            variant="ghost"
            size="icon"
            className="text-muted-foreground hover:text-destructive"
            aria-label={`Hapus ${row.name || "obat"}`}
            onClick={() => remove(row)}
        >
            <Trash2 className="h-4 w-4" />
        </Button>
    )
}

function alternatives(row: Row): string {
    return row.alternatives?.join(" / ") ?? ""
}
