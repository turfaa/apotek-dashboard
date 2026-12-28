"use client"

import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Subtitle } from "@/components/typography"
import { Suspense, useState, useMemo } from "react"
import { Session } from "next-auth"
import { getLastDrugSales } from "@/lib/api/last-drug-sales"
import { TablePromise } from "@/cui/components/table"
import Link from "next/link"
import Loading from "@/components/loading"

const DEFAULT_DRUG_SALES_LIMIT = 5

interface LastSalesDialogProps {
    drugCode: string
    drugName: string
    session: Session | null
}

export default function LastSalesDialog({
    drugCode,
    drugName,
    session,
}: LastSalesDialogProps): React.ReactElement {
    const [isOpen, setIsOpen] = useState(false)
    const salesPromise = useMemo(() => {
        if (!isOpen) return Promise.resolve({ header: [], rows: [] })
        return getLastDrugSales(drugCode, DEFAULT_DRUG_SALES_LIMIT, session)
    }, [drugCode, session, isOpen])

    return (
        <Dialog open={isOpen} onOpenChange={setIsOpen}>
            <DialogTrigger asChild>
                <Button
                    variant="link"
                    className="h-auto p-0 text-link"
                    aria-label={`Harga penjualan terakhir: ${drugName}`}
                >
                    Jual
                </Button>
            </DialogTrigger>
            {/* Only the rows scroll: the title, close button and link stay put. */}
            <DialogContent className="max-w-4xl grid-rows-[auto_minmax(0,1fr)_auto]">
                <DialogHeader>
                    <DialogTitle>Penjualan Obat Terakhir: {drugName}</DialogTitle>
                </DialogHeader>
                <div className="overflow-y-auto md:rounded-md md:border">
                    <Suspense fallback={<Loading />}>
                        <TablePromise tablePromise={salesPromise} />
                    </Suspense>
                </div>
                <DialogFooter>
                    <Link
                        href={`/sales/by-drug?drug-code=${drugCode}`}
                        target="_blank"
                    >
                        <Subtitle className="cursor-pointer hover:underline">
                            Lihat lebih banyak
                        </Subtitle>
                    </Link>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
