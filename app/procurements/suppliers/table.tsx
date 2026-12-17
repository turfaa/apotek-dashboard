"use client"

import { Alert, AlertDescription } from "@/components/ui/alert"
import { Skeleton } from "@/components/ui/skeleton"
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table"
import { SavedSupplierBankAccount } from "@/lib/api/debt-payment"
import { useSupplierBankAccounts } from "@/lib/api/hooks"
import { Supplier } from "@/lib/api/supplier"
import useSearch from "@/lib/search-hook"
import { use, useMemo } from "react"
import { useDebounce } from "use-debounce"
import { SupplierBankAccountCell } from "./bank-account-cell"

const headers = ["No", "Kode", "Nama", "Alamat", "Telepon", "Rekening"]

export interface SuppliersTableProps {
    suppliersPromise: Promise<Supplier[]>
}

export default function SuppliersTable({
    suppliersPromise,
}: SuppliersTableProps): React.ReactElement {
    const suppliers = use(suppliersPromise)
    const { query } = useSearch()
    const [debouncedQuery] = useDebounce(query, 200)
    const {
        data: bankAccounts,
        error: bankAccountsError,
        isLoading: bankAccountsLoading,
    } = useSupplierBankAccounts()

    const accountsBySupplier = useMemo(
        () =>
            new Map<number, SavedSupplierBankAccount>(
                bankAccounts?.map((a) => [a.supplierVmedisId, a]),
            ),
        [bankAccounts],
    )

    const searchTexts = useMemo(
        () =>
            suppliers.map((s) => {
                const account = accountsBySupplier.get(s.vmedisId)?.bankAccount
                const accountText = account
                    ? [
                        account.bankName,
                        account.bankBIC,
                        account.accountNumber,
                        account.accountName,
                    ]
                    : bankAccounts
                        ? ["belum diisi"]
                        : []
                return [
                    s.code,
                    s.name,
                    s.address,
                    s.city,
                    s.phone,
                    s.mobilePhone,
                    ...accountText,
                ]
                    .join(" ")
                    .toLowerCase()
            }),
        [suppliers, accountsBySupplier, bankAccounts],
    )

    const filtered = useMemo(() => {
        const terms = debouncedQuery.toLowerCase().split(/\s+/).filter(Boolean)
        if (terms.length === 0) {
            return suppliers
        }

        return suppliers.filter((_, i) =>
            terms.every((term) => searchTexts[i].includes(term)),
        )
    }, [suppliers, searchTexts, debouncedQuery])

    const lastSyncedAt = useMemo(() => {
        const times = suppliers.map((s) => new Date(s.updatedAt).getTime())
        return times.length > 0 ? new Date(Math.max(...times)) : null
    }, [suppliers])

    const emptyText =
        suppliers.length === 0
            ? "Belum ada supplier. Tekan Sinkronkan untuk mengambil data dari Vmedis."
            : "Tidak ada supplier yang cocok."

    return (
        <>
            <div className="flex flex-col sm:flex-row sm:justify-between gap-1 px-4 py-3 border-b text-sm text-muted-foreground">
                <span>
                    {filtered.length === suppliers.length
                        ? `${suppliers.length} supplier`
                        : `${filtered.length} dari ${suppliers.length} supplier`}
                </span>
                {lastSyncedAt && (
                    <span>
                        Terakhir disinkronkan:{" "}
                        {lastSyncedAt.toLocaleString("id-ID", {
                            dateStyle: "medium",
                            timeStyle: "short",
                            timeZone: "Asia/Jakarta",
                        })}
                    </span>
                )}
            </div>

            {bankAccountsError && (
                <Alert variant="destructive" className="m-4 w-auto">
                    <AlertDescription>
                        Gagal memuat rekening supplier. Muat ulang halaman
                        untuk mencoba lagi.
                    </AlertDescription>
                </Alert>
            )}

            {/* Phones: one card per supplier, with every field of the row. */}
            <ol className="flex flex-col divide-y md:hidden print:hidden">
                {filtered.length === 0 && (
                    <li className="px-4 py-10 text-center text-sm text-muted-foreground">
                        {emptyText}
                    </li>
                )}
                {filtered.map((supplier, index) => (
                    <SupplierCard
                        key={supplier.vmedisId}
                        number={index + 1}
                        supplier={supplier}
                        account={
                            accountsBySupplier.get(supplier.vmedisId) ?? null
                        }
                        isLoading={bankAccountsLoading}
                        failed={!!bankAccountsError}
                    />
                ))}
            </ol>

            <div className="hidden md:block print:block">
                <Table>
                    <TableHeader>
                        <TableRow>
                            {headers.map((header) => (
                                <TableHead key={header}>{header}</TableHead>
                            ))}
                        </TableRow>
                    </TableHeader>

                    <TableBody>
                        {filtered.length === 0 && (
                            <TableRow>
                                <TableCell
                                    colSpan={headers.length}
                                    className="h-24 text-center text-muted-foreground"
                                >
                                    {emptyText}
                                </TableCell>
                            </TableRow>
                        )}

                        {filtered.map((supplier, index) => (
                            <TableRow key={supplier.vmedisId}>
                                <TableCell className="w-12 text-muted-foreground">
                                    {index + 1}
                                </TableCell>
                                <TableCell className="whitespace-nowrap">
                                    {supplier.code}
                                </TableCell>
                                <TableCell className="font-medium">
                                    {supplier.name}
                                </TableCell>
                                <TableCell>
                                    <div>{supplier.address}</div>
                                    {supplier.city && (
                                        <div className="text-muted-foreground">
                                            {supplier.city}
                                        </div>
                                    )}
                                </TableCell>
                                <TableCell className="whitespace-nowrap">
                                    {[supplier.phone, supplier.mobilePhone]
                                        .filter(Boolean)
                                        .map((phone) => (
                                            <div key={phone}>{phone}</div>
                                        ))}
                                </TableCell>
                                <TableCell className="min-w-[220px]">
                                    <SupplierBankAccountCell
                                        supplier={supplier}
                                        account={
                                            accountsBySupplier.get(
                                                supplier.vmedisId,
                                            ) ?? null
                                        }
                                        isLoading={bankAccountsLoading}
                                        failed={!!bankAccountsError}
                                    />
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </div>
        </>
    )
}

function SupplierCard({
    number,
    supplier,
    account,
    isLoading,
    failed,
}: {
    number: number
    supplier: Supplier
    account: SavedSupplierBankAccount | null
    isLoading: boolean
    failed: boolean
}): React.ReactElement {
    const address = [supplier.address, supplier.city].filter(Boolean)
    const phones = [supplier.phone, supplier.mobilePhone].filter(Boolean)

    return (
        <li className="flex flex-col gap-2 p-4 text-sm">
            <div className="flex items-baseline gap-2">
                <span className="tabular-nums text-muted-foreground">
                    {number}.
                </span>
                <span className="min-w-0 flex-1 text-base font-medium [overflow-wrap:anywhere]">
                    {supplier.name}
                </span>
                <span className="shrink-0 text-muted-foreground">
                    {supplier.code}
                </span>
            </div>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5">
                <dt className="text-muted-foreground">Alamat</dt>
                <dd className="min-w-0 [overflow-wrap:anywhere]">
                    {address.length > 0 ? address.join(", ") : "-"}
                </dd>
                <dt className="text-muted-foreground">Telepon</dt>
                <dd className="min-w-0 [overflow-wrap:anywhere]">
                    {phones.length > 0 ? phones.join(" / ") : "-"}
                </dd>
                <dt className="text-muted-foreground">Rekening</dt>
                <dd className="min-w-0 [overflow-wrap:anywhere]">
                    <SupplierBankAccountCell
                        supplier={supplier}
                        account={account}
                        isLoading={isLoading}
                        failed={failed}
                    />
                </dd>
            </dl>
        </li>
    )
}

export function SuppliersTableFallback(): React.ReactElement {
    return (
        <Table>
            <TableHeader>
                <TableRow>
                    {headers.map((header) => (
                        <TableHead key={header}>{header}</TableHead>
                    ))}
                </TableRow>
            </TableHeader>

            <TableBody>
                {Array.from({ length: 8 }).map((_, index) => (
                    <TableRow key={index}>
                        {headers.map((header) => (
                            <TableCell key={header}>
                                <Skeleton className="h-4 w-[100px]" />
                            </TableCell>
                        ))}
                    </TableRow>
                ))}
            </TableBody>
        </Table>
    )
}
