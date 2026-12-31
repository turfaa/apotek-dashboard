"use client"

import React from "react"
import Link from "next/link"
import useSWR from "swr"
import { toast } from "sonner"
import { CopyIcon } from "@radix-ui/react-icons"
import { Table } from "@/cui/components"
import { RecordDetail, RecordLink, RecordSection } from "@/cui/types"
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
    /**
     * Title the dialog with the record's own title (e.g. "Retur Penjualan
     * PJ…") instead of the id, for records whose id means nothing to people.
     */
    titleFromRecord?: boolean
    /** What a record is called, e.g. "faktur" (default) or "retur". */
    noun?: string
}

/** Where a record's link opens: the list page with its detail open. */
export function recordLinkHref(link: RecordLink): string {
    const page = link.kind === "sale-return" ? "/sales/returns" : "/sales/invoices"
    return `${page}?invoice=${encodeURIComponent(link.id)}`
}

/**
 * Shows one invoice: a dialog on wide screens, a full-height sheet on phones.
 */
export function InvoiceDetail({
    path,
    invoiceNumber,
    onClose,
    links,
    titleFromRecord,
    noun = "faktur",
}: InvoiceDetailProps): React.ReactElement {
    const isPhone = useIsPhone()
    // Shares the body's request (same SWR key).
    const { data: record } = useSWR(
        titleFromRecord && invoiceNumber ? [path, invoiceNumber] : null,
        ([p, n]) => getInvoice(p, n),
        { shouldRetryOnError: (err) => !(err instanceof InvoiceNotFoundError) },
    )
    const title = titleFromRecord
        ? (record?.title ?? "Memuat…")
        : invoiceNumber
    const open = invoiceNumber !== null
    const onOpenChange = (isOpen: boolean) => {
        if (!isOpen) onClose()
    }

    const body = invoiceNumber && (
        <InvoiceDetailBody
            path={path}
            invoiceNumber={invoiceNumber}
            links={links}
            showTitle={!titleFromRecord}
            noun={noun}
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
                        {title}
                    </SheetTitle>
                    <SheetDescription className="sr-only">
                        Detail {noun}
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
                    {title}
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
    showTitle,
    noun,
}: {
    path: InvoiceListPath
    invoiceNumber: string
    links?: (record: RecordDetail) => DetailLink[]
    showTitle: boolean
    noun: string
}): React.ReactElement {
    const { data, error, isLoading, mutate } = useSWR(
        [path, invoiceNumber],
        ([p, n]) => getInvoice(p, n),
        { shouldRetryOnError: (err) => !(err instanceof InvoiceNotFoundError) },
    )

    if (error instanceof InvoiceNotFoundError) {
        return (
            <Alert>
                <AlertTitle>{capitalize(noun)} tidak ditemukan</AlertTitle>
                <AlertDescription>
                    {capitalize(noun)} tidak ditemukan atau sudah dihapus di Vmedis.
                </AlertDescription>
            </Alert>
        )
    }

    if (error) {
        return (
            <Alert variant="destructive">
                <AlertTitle>Gagal memuat {noun}</AlertTitle>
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
            toast.success(`Tautan ${noun} disalin`)
        } catch {
            toast.error("Gagal menyalin tautan")
        }
    }

    return (
        <div className="flex flex-col gap-5 min-w-0">
            {showTitle && (
                <p className="text-sm text-muted-foreground -mt-2">{data.title}</p>
            )}

            <MetaGrid meta={data.meta} />

            <div className="overflow-x-auto md:rounded-md md:border">
                <Table
                    table={data.items}
                    empty={
                        <span className="text-muted-foreground">
                            Tidak ada baris obat.
                        </span>
                    }
                />
            </div>

            <Totals totals={data.totals} />

            {data.returns && data.returns.length > 0 && (
                <section aria-label="Retur" className="flex flex-col gap-3">
                    <h3 className="text-base font-semibold">
                        Retur ({data.returns.length})
                    </h3>
                    {data.returns.map((section) => (
                        <ReturnSection key={section.id} section={section} />
                    ))}
                </section>
            )}

            <div className="flex flex-wrap gap-2 justify-end">
                {(data.links ?? []).map((link) => (
                    <Button key={`${link.kind}:${link.id}`} variant="outline" asChild>
                        <Link href={recordLinkHref(link)}>{link.label}</Link>
                    </Button>
                ))}
                {links?.(data).map((link) => (
                    <Button key={link.href} variant="outline" asChild>
                        <Link href={link.href}>{link.label}</Link>
                    </Button>
                ))}
                <Button onClick={copyLink}>
                    <CopyIcon className="mr-2 h-4 w-4" />
                    Salin tautan {noun}
                </Button>
            </div>
        </div>
    )
}

function capitalize(word: string): string {
    return word.charAt(0).toUpperCase() + word.slice(1)
}

function MetaGrid({ meta }: { meta: RecordDetail["meta"] }): React.ReactElement {
    return (
        <dl className="grid grid-cols-2 md:grid-cols-4 gap-x-4 gap-y-3 text-sm">
            {meta.map((m) => (
                <div key={m.label} className="flex flex-col min-w-0">
                    <dt className="text-muted-foreground">{m.label}</dt>
                    <dd className="font-medium break-words">{m.value}</dd>
                </div>
            ))}
        </dl>
    )
}

function Totals({ totals }: { totals: RecordDetail["totals"] }): React.ReactElement {
    return (
        <dl className="ml-auto w-full sm:w-96 flex flex-col gap-1.5 text-sm">
            {totals.map((t) => (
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
    )
}

/** One return of the invoice: when, who, its drugs and its total. */
function ReturnSection({ section }: { section: RecordSection }): React.ReactElement {
    return (
        <div className="flex flex-col gap-3 rounded-md border border-amber-500/40 bg-amber-50/40 p-3 dark:bg-amber-950/20">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-medium">{section.title}</h4>
                <Button variant="link" size="sm" className="h-auto p-0" asChild>
                    <Link
                        href={recordLinkHref({
                            kind: "sale-return",
                            id: section.id,
                            label: "",
                        })}
                    >
                        Buka retur
                    </Link>
                </Button>
            </div>
            <MetaGrid meta={section.meta} />
            <div className="overflow-x-auto md:rounded-md md:border md:bg-background">
                <Table table={section.items} />
            </div>
            <Totals totals={section.totals} />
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
