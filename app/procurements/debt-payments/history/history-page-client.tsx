"use client"

import { useState } from "react"
import Link from "next/link"
import { parseAsInteger, parseAsString, useQueryStates } from "nuqs"
import { Download, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { EmptyState } from "@/components/empty-state"
import { ListFilters } from "@/components/list-filters"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table"
import { useDebtPaymentFile, useDebtPaymentFileCreators, useDebtPaymentFiles } from "@/lib/api/hooks"
import { AccountSource, DebtPaymentApiError, FileTransfer, downloadFile } from "@/lib/api/debt-payment"
import { rupiah } from "@/lib/rupiah"
import { useRupiahFormat } from "@/lib/rupiah-format-context"
import { formatDate, formatDateTime } from "../format"

const pageSize = 20
const anyone = "ALL"

const accountSourceLabel: Record<AccountSource, string> = {
    saved: "Rekening tersimpan",
    one_time: "Rekening sekali pakai",
    manual: "Penerima manual",
}

// Riwayat File: every OCBC file made from Pembayaran Hutang. The filters and
// the open file live in the URL, so the link after downloading (?file=ID)
// opens that file's detail.
export function DebtPaymentHistoryClient(): React.ReactElement {
    const { format: rupiahFormat } = useRupiahFormat()
    const [params, setParams] = useQueryStates({
        from: parseAsString,
        to: parseAsString,
        creator: parseAsString,
        q: parseAsString,
        page: parseAsInteger,
        file: parseAsInteger,
    })
    const page = params.page ?? 1

    const { data, error, isLoading, isValidating, mutate } = useDebtPaymentFiles({
        from: params.from ?? undefined,
        to: params.to ?? undefined,
        createdBy: params.creator ?? undefined,
        q: params.q ?? undefined,
        page,
        pageSize,
    })
    const { data: creators } = useDebtPaymentFileCreators()

    const setFilter = (update: Partial<Omit<typeof params, "page" | "file">>) =>
        void setParams({ ...update, page: null })

    const pages = data ? Math.max(1, Math.ceil(data.total / pageSize)) : 1
    const hasFilters = Boolean(params.from || params.to || params.creator || params.q)
    const resetFilters = () => void setParams({ from: null, to: null, creator: null, q: null, page: null })

    return (
        <div className="flex flex-col gap-4">
            <ListFilters
                activeCount={[params.from, params.to, params.creator].filter(Boolean).length}
                search={
                    <div className="flex flex-col gap-1.5">
                        <Label htmlFor="file-q">Cari</Label>
                        <Input
                            id="file-q"
                            placeholder="Nama file, supplier, atau nomor faktur…"
                            defaultValue={params.q ?? ""}
                            onKeyDown={(e) => {
                                if (e.key === "Enter") setFilter({ q: e.currentTarget.value.trim() || null })
                            }}
                            onBlur={(e) => {
                                const q = e.target.value.trim() || null
                                if (q !== params.q) setFilter({ q })
                            }}
                        />
                    </div>
                }
            >
                <div className="flex flex-col gap-1.5">
                    <Label htmlFor="file-from">Dibuat dari</Label>
                    <Input
                        id="file-from"
                        type="date"
                        value={params.from ?? ""}
                        onChange={(e) => setFilter({ from: e.target.value || null })}
                        className="w-full md:w-[170px]"
                    />
                </div>
                <div className="flex flex-col gap-1.5">
                    <Label htmlFor="file-to">sampai</Label>
                    <Input
                        id="file-to"
                        type="date"
                        value={params.to ?? ""}
                        onChange={(e) => setFilter({ to: e.target.value || null })}
                        className="w-full md:w-[170px]"
                    />
                </div>
                <div className="flex flex-col gap-1.5">
                    <Label htmlFor="file-creator">Dibuat oleh</Label>
                    <Select
                        value={params.creator ?? anyone}
                        onValueChange={(v) => setFilter({ creator: v === anyone ? null : v })}
                    >
                        <SelectTrigger id="file-creator" className="w-full md:w-[240px]">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value={anyone}>Semua</SelectItem>
                            {(creators ?? []).map((email) => (
                                <SelectItem key={email} value={email}>
                                    {email}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                {hasFilters && (
                    <Button
                        variant="ghost"
                        onClick={resetFilters}
                    >
                        Reset filter
                    </Button>
                )}
            </ListFilters>

            {error ? (
                <EmptyState
                    tone="error"
                    className="rounded-lg border"
                    title="Gagal memuat riwayat file"
                    description="Periksa koneksi, lalu coba lagi."
                    action={
                        <Button size="sm" variant="outline" onClick={() => void mutate()}>
                            Coba lagi
                        </Button>
                    }
                />
            ) : isLoading || !data ? (
                <Skeleton className="h-[320px] w-full" />
            ) : data.files.length === 0 ? (
                <EmptyState
                    className="rounded-lg border"
                    title={hasFilters ? "Tidak ada file yang cocok dengan filter" : "Belum ada file yang dibuat"}
                    description={
                        hasFilters
                            ? "Ubah pencarian atau tanggal, atau hapus filter."
                            : "File dibuat dari halaman Pembayaran Hutang."
                    }
                    action={
                        hasFilters ? (
                            <Button size="sm" variant="outline" onClick={resetFilters}>
                                Reset filter
                            </Button>
                        ) : (
                            <Button size="sm" variant="outline" asChild>
                                <Link href="/procurements/debt-payments">Buka Pembayaran Hutang</Link>
                            </Button>
                        )
                    }
                />
            ) : (
                <div className={isValidating ? "opacity-60" : undefined}>
                    <ul className="flex flex-col gap-2 md:hidden">
                        {data.files.map((f) => (
                            <li key={f.id} className="rounded-lg border p-3">
                                <div className="flex items-start justify-between gap-3">
                                    <button
                                        type="button"
                                        className="min-w-0 break-all text-left font-medium text-link underline-offset-4 hover:underline"
                                        onClick={() => void setParams({ file: f.id })}
                                    >
                                        {f.filename}
                                    </button>
                                    <span className="shrink-0 font-semibold tabular-nums">
                                        {rupiah.format(Number(f.total), rupiahFormat)}
                                    </span>
                                </div>
                                <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                                    <dt className="text-muted-foreground">Dibuat</dt>
                                    <dd>{formatDateTime(f.createdAt)}</dd>
                                    <dt className="text-muted-foreground">Tanggal transfer</dt>
                                    <dd>{formatDate(f.valueDate)}</dd>
                                    <dt className="text-muted-foreground">Transfer</dt>
                                    <dd>
                                        {f.transferCount} · {f.invoiceCount} faktur
                                    </dd>
                                    <dt className="text-muted-foreground">Penerima</dt>
                                    <dd className="min-w-0 break-words">{f.payees.join(", ")}</dd>
                                    <dt className="text-muted-foreground">Dibuat oleh</dt>
                                    <dd className="min-w-0 break-all">{f.createdByEmail}</dd>
                                </dl>
                                <div className="mt-2 flex justify-end">
                                    <DownloadButton fileId={f.id} />
                                </div>
                            </li>
                        ))}
                    </ul>
                    <div className="hidden overflow-x-auto rounded-lg border md:block">
                        <Table className="min-w-[860px]">
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Dibuat</TableHead>
                                    <TableHead>Nama File</TableHead>
                                    <TableHead>Penerima</TableHead>
                                    <TableHead className="text-right">Transfer</TableHead>
                                    <TableHead className="text-right">Total</TableHead>
                                    <TableHead>Dibuat oleh</TableHead>
                                    <TableHead />
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {data.files.map((f) => (
                                    <TableRow key={f.id}>
                                        <TableCell className="whitespace-nowrap">
                                            {formatDateTime(f.createdAt)}
                                            <div className="text-xs text-muted-foreground">
                                                Tanggal transfer {formatDate(f.valueDate)}
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            <button
                                                type="button"
                                                className="text-left font-medium underline-offset-4 hover:underline"
                                                onClick={() => void setParams({ file: f.id })}
                                            >
                                                {f.filename}
                                            </button>
                                        </TableCell>
                                        <TableCell className="max-w-[280px]">
                                            <span className="line-clamp-2">{f.payees.join(", ")}</span>
                                        </TableCell>
                                        <TableCell className="text-right tabular-nums whitespace-nowrap">
                                            {f.transferCount}
                                            <div className="text-xs text-muted-foreground">{f.invoiceCount} faktur</div>
                                        </TableCell>
                                        <TableCell className="text-right font-semibold tabular-nums whitespace-nowrap">
                                            {rupiah.format(Number(f.total), rupiahFormat)}
                                        </TableCell>
                                        <TableCell className="text-sm">{f.createdByEmail}</TableCell>
                                        <TableCell className="text-right">
                                            <DownloadButton fileId={f.id} />
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                    {pages > 1 && (
                        <div className="mt-3 flex flex-wrap items-center justify-end gap-3 text-sm">
                            <span className="text-muted-foreground">
                                Halaman {page} dari {pages} · {data.total} file
                            </span>
                            <Button
                                size="sm"
                                variant="outline"
                                disabled={page <= 1}
                                onClick={() => void setParams({ page: page - 1 })}
                            >
                                Sebelumnya
                            </Button>
                            <Button
                                size="sm"
                                variant="outline"
                                disabled={page >= pages}
                                onClick={() => void setParams({ page: page + 1 })}
                            >
                                Berikutnya
                            </Button>
                        </div>
                    )}
                </div>
            )}

            <FileDetailDialog
                fileId={params.file ?? undefined}
                onClose={() => void setParams({ file: null })}
            />
        </div>
    )
}

function DownloadButton({ fileId, label }: { fileId: number; label?: string }): React.ReactElement {
    const [busy, setBusy] = useState(false)

    const download = async () => {
        setBusy(true)
        try {
            await downloadFile(fileId)
        } catch (err) {
            console.error("Failed to download debt payment file:", err)
            toast.error(
                err instanceof DebtPaymentApiError && err.status === 500
                    ? "File tersimpan rusak dan tidak diunduh. Hubungi pengelola sistem."
                    : "Gagal mengunduh file. Coba lagi.",
            )
        } finally {
            setBusy(false)
        }
    }

    return (
        <Button size="sm" variant="outline" onClick={download} disabled={busy}>
            {busy ? <Loader2 className="animate-spin" /> : <Download />}
            {label ?? "Unduh"}
        </Button>
    )
}

function FileDetailDialog({ fileId, onClose }: { fileId: number | undefined; onClose: () => void }): React.ReactElement {
    const { format: rupiahFormat } = useRupiahFormat()
    const { data, error, isLoading } = useDebtPaymentFile(fileId)

    return (
        <Dialog open={fileId !== undefined} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl">
                <DialogHeader>
                    <DialogTitle>{data?.filename ?? "Detail file"}</DialogTitle>
                    <DialogDescription>
                        {data
                            ? `Dibuat ${formatDateTime(data.createdAt)} oleh ${data.createdByEmail} · tanggal transfer ${formatDate(data.valueDate)}`
                            : "Memuat…"}
                    </DialogDescription>
                </DialogHeader>

                {error ? (
                    <Alert variant="destructive">
                        <AlertDescription>
                            {error instanceof DebtPaymentApiError && error.status === 404
                                ? "File tidak ditemukan."
                                : "Gagal memuat detail file."}
                        </AlertDescription>
                    </Alert>
                ) : isLoading || !data ? (
                    <Skeleton className="h-[240px] w-full" />
                ) : (
                    <div className="flex flex-col gap-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="text-sm">
                                {data.transferCount} transfer · {data.invoiceCount} faktur · Total{" "}
                                <strong>{rupiah.format(Number(data.total), rupiahFormat)}</strong>
                            </div>
                            <DownloadButton fileId={data.id} label="Unduh ulang" />
                        </div>
                        {data.transfers.map((t) => (
                            <TransferDetail key={t.position} transfer={t} />
                        ))}
                        <p className="break-all text-xs text-muted-foreground">SHA-256: {data.sha256}</p>
                    </div>
                )}
            </DialogContent>
        </Dialog>
    )
}

function TransferDetail({ transfer: t }: { transfer: FileTransfer }): React.ReactElement {
    const { format: rupiahFormat } = useRupiahFormat()

    return (
        <div className="rounded-lg border p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                    <div className="font-medium">
                        {t.position}. {t.supplier?.name ?? t.payeeName}
                        {t.manual && (
                            <Badge variant="secondary" className="ml-2">
                                Manual
                            </Badge>
                        )}
                    </div>
                    <div className="text-sm text-muted-foreground">
                        {t.bankAccount.bankName} · {t.bankAccount.accountNumber} · a.n. {t.bankAccount.accountName}
                    </div>
                    <div className="text-xs text-muted-foreground">
                        {accountSourceLabel[t.accountSource]} · Ref {t.customerRef}
                    </div>
                </div>
                <div className="text-right">
                    <div className="font-semibold tabular-nums">{rupiah.format(Number(t.amount), rupiahFormat)}</div>
                    {t.amountEdited && (
                        <div className="text-xs text-orange-700 dark:text-orange-300">
                            Diubah dari {rupiah.format(Number(t.outstandingTotal), rupiahFormat)}
                        </div>
                    )}
                </div>
            </div>
            <div className="mt-2 text-sm">
                <span className="text-muted-foreground">Berita:</span> {t.remark}
                {t.remarkEdited && <span className="ml-1 text-xs text-muted-foreground">(diubah)</span>}
            </div>
            {t.invoices.length > 0 && (
                <Table className="mt-2">
                    <TableHeader>
                        <TableRow>
                            <TableHead>No. Faktur</TableHead>
                            <TableHead>Tanggal</TableHead>
                            <TableHead className="text-right">Kekurangan saat itu</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {t.invoices.map((i) => (
                            <TableRow key={i.vmedisId}>
                                <TableCell>{i.invoiceNumber}</TableCell>
                                <TableCell>{formatDate(i.invoiceDate)}</TableCell>
                                <TableCell className="text-right tabular-nums">
                                    {rupiah.format(Number(i.outstanding), rupiahFormat)}
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            )}
        </div>
    )
}
