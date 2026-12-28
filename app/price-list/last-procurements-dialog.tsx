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
import { getLastDrugProcurements } from "@/lib/api/last-drug-procurements"
import { TablePromise } from "@/cui/components/table"
import Link from "next/link"
import Loading from "@/components/loading"

const DEFAULT_DRUG_PROCUREMENTS_LIMIT = 5

interface LastProcurementsDialogProps {
    drugCode: string
    drugName: string
    session: Session | null
}

export default function LastProcurementsDialog({
    drugCode,
    drugName,
    session,
}: LastProcurementsDialogProps): React.ReactElement {
    const [isOpen, setIsOpen] = useState(false)
    const procurementsPromise = useMemo(() => {
        if (!isOpen) return Promise.resolve({ header: [], rows: [] })
        return getLastDrugProcurements(
            drugCode,
            DEFAULT_DRUG_PROCUREMENTS_LIMIT,
            session,
        )
    }, [drugCode, session, isOpen])

    return (
        <Dialog open={isOpen} onOpenChange={setIsOpen}>
            <DialogTrigger asChild>
                <Button
                    variant="link"
                    className="h-auto p-0 text-link"
                    aria-label={`Harga pembelian terakhir: ${drugName}`}
                >
                    Beli
                </Button>
            </DialogTrigger>
            {/* Only the rows scroll: the title, close button and link stay put. */}
            <DialogContent className="max-w-4xl grid-rows-[auto_minmax(0,1fr)_auto]">
                <DialogHeader>
                    <DialogTitle>Pembelian Obat Terakhir: {drugName}</DialogTitle>
                </DialogHeader>
                <div className="overflow-y-auto md:rounded-md md:border">
                    <Suspense fallback={<Loading />}>
                        <TablePromise tablePromise={procurementsPromise} />
                    </Suspense>
                </div>
                <DialogFooter>
                    <Link
                        href={`/procurements/by-drug?drug-code=${drugCode}`}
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
