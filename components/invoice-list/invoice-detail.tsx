"use client"

import React from "react"
import Link from "next/link"
import useSWR from "swr"
import { toast } from "sonner"
import { CopyIcon } from "@radix-ui/react-icons"
import { Table } from "@/cui/components"
import { RecordDetail } from "@/cui/types"
import {
    InvoiceListPath,
    InvoiceNotFoundError,
    getInvoice,
} from "@/lib/api/invoices"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from "@/components/ui/dialog"
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetTitle,
} from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"
import { useIsPhone } from "./use-media-query"

export interface DetailLink {
    label: string
    href: string
}

export interface InvoiceDetailProps {
    path: InvoiceListPath
    /** The open invoice's number; the dialog is closed when null. */
    invoiceNumber: string | null
    onClose: () => void
    /** Links to related pages, from the loaded invoice. */
    links?: (record: RecordDetail) => DetailLink[]
}

/**
 * Shows one invoice: a dialog on wide screens, a full-height sheet on phones.
 */
export function InvoiceDetail({
    path,
    invoiceNumber,
    onClose,
    links,
}: InvoiceDetailProps): React.ReactElement {
    const isPhone = useIsPhone()
    const open = invoiceNumber !== null
    const onOpenChange = (isOpen: boolean) => {
        if (!isOpen) onClose()
    }

    const body = invoiceNumber && (
        <InvoiceDetailBody
            path={path}
            invoiceNumber={invoiceNumber}
            links={links}
        />
    )

    if (isPhone) {
        return (
            <Sheet open={open} onOpenChange={onOpenChange}>
                <SheetContent
                    side="bottom"
                    className="h-[100dvh] overflow-y-auto"
                >
                    <SheetTitle className="pr-8 break-all">
                        {invoiceNumber}
                    </SheetTitle>
                    <SheetDescription className="sr-only">
                        Detail faktur
                    </SheetDescription>
                    {body}
                </SheetContent>
            </Sheet>
        )
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto">
                <DialogTitle className="pr-8 break-all">
                    {invoiceNumber}
                </DialogTitle>
                <DialogDescription className="sr-only">
                    Detail faktur
                </DialogDescription>
                {body}
            </DialogContent>
        </Dialog>
    )
}

function InvoiceDetailBody({
    path,
    invoiceNumber,
    links,
}: {
    path: InvoiceListPath
    invoiceNumber: string
    links?: (record: RecordDetail) => DetailLink[]
}): React.ReactElement {
    const { data, error, isLoading, mutate } = useSWR(
        [path, invoiceNumber],
        ([p, n]) => getInvoice(p, n),
        { shouldRetryOnError: (err) => !(err instanceof InvoiceNotFoundError) },
    )

    if (error instanceof InvoiceNotFoundError) {
        return (
            <Alert>
                <AlertTitle>Faktur tidak ditemukan</AlertTitle>
                <AlertDescription>
                    Faktur tidak ditemukan atau sudah dihapus di Vmedis.
                </AlertDescription>
            </Alert>
        )
    }

    if (error) {
        return (
            <Alert variant="destructive">
                <AlertTitle>Gagal memuat faktur</AlertTitle>
                <AlertDescription className="flex flex-col items-start gap-2">
                    <span>{error.message}</span>
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => mutate()}
                    >
                        Coba lagi
                    </Button>
                </AlertDescription>
            </Alert>
        )
    }

    if (isLoading || !data) {
        return <InvoiceDetailFallback />
    }

    const copyLink = async () => {
        try {
            await navigator.clipboard.writeText(window.location.href)
            toast.success("Tautan faktur disalin")
        } catch {
            toast.error("Gagal menyalin tautan")
        }
    }

    return (
        <div className="flex flex-col gap-5 min-w-0">
            <p className="text-sm text-muted-foreground -mt-2">{data.title}</p>

            <dl className="grid grid-cols-2 md:grid-cols-4 gap-x-4 gap-y-3 text-sm">
                {data.meta.map((m) => (
                    <div key={m.label} className="flex flex-col min-w-0">
                        <dt className="text-muted-foreground">{m.label}</dt>
                        <dd className="font-medium break-words">{m.value}</dd>
                    </div>
                ))}
            </dl>

            <div className="overflow-x-auto md:rounded-md md:border">
                <Table
                    table={data.items}
                    empty={
                        <span className="text-muted-foreground">
                            Faktur ini tidak punya baris obat.
                        </span>
                    }
                />
            </div>

            <dl className="ml-auto w-full sm:w-96 flex flex-col gap-1.5 text-sm">
                {data.totals.map((t) => (
                    <div
                        key={t.label}
                        className={cn(
                            "flex justify-between gap-4",
                            t.emphasis && "border-t pt-2 text-base font-semibold",
                        )}
                    >
                        <dt className={cn(!t.emphasis && "text-muted-foreground")}>
                            {t.label}
                        </dt>
                        <dd className="tabular-nums text-right">{t.value}</dd>
                    </div>
                ))}
            </dl>

            <div className="flex flex-wrap gap-2 justify-end">
                {links?.(data).map((link) => (
                    <Button key={link.href} variant="outline" asChild>
                        <Link href={link.href}>{link.label}</Link>
                    </Button>
                ))}
                <Button onClick={copyLink}>
                    <CopyIcon className="mr-2 h-4 w-4" />
                    Salin tautan faktur
                </Button>
            </div>
        </div>
    )
}

function InvoiceDetailFallback(): React.ReactElement {
    return (
        <div className="flex flex-col gap-4" aria-busy="true">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {Array.from({ length: 8 }).map((_, i) => (
                    <div key={i} className="flex flex-col gap-1.5">
                        <Skeleton className="h-3 w-16" />
                        <Skeleton className="h-4 w-28" />
                    </div>
                ))}
            </div>
            <Skeleton className="h-40 w-full" />
            <Skeleton className="h-24 w-full sm:w-96 ml-auto" />
        </div>
    )
}
