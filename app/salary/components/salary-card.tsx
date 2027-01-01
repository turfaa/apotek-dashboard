import { Salary } from "@/lib/api/salary"
import { rupiah } from "@/lib/rupiah"
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import Link from "next/link"

// The component apotek-hris adds for Penjualan Barang ED bonuses.
const ED_SALES_COMPONENT = "Bonus penjualan ED"
// And for leave converted into salary on Uangkan Cuti.
const LEAVE_CONVERSION_COMPONENT = "Cuti diuangkan"

export interface SalaryCardProps {
    salary: Salary
    employeeName: string
    monthDisplay: string
    // Where the "Bonus penjualan ED" component links to: the records it is
    // made of. Unlinked when absent, as in printed snapshots.
    edSalesHref?: string
    // Likewise for "Cuti diuangkan": Uangkan Cuti for the month.
    leaveConversionsHref?: string
}

export function SalaryCard({
    salary,
    employeeName,
    monthDisplay,
    edSalesHref,
    leaveConversionsHref,
}: SalaryCardProps): React.ReactElement {
    const hrefOf = (description: string): string | undefined => {
        if (description.startsWith(ED_SALES_COMPONENT)) return edSalesHref
        if (description.startsWith(LEAVE_CONVERSION_COMPONENT)) return leaveConversionsHref
        return undefined
    }

    return (
        <Card>
            <CardHeader className="px-4 sm:px-6">
                <CardTitle>
                    Gaji {employeeName} - {monthDisplay}
                </CardTitle>
            </CardHeader>
            <CardContent className="px-4 sm:px-6">
                <div className="space-y-4">
                    <Table className="text-xs sm:text-sm">
                        <TableHeader>
                            <TableRow>
                                <TableHead>Komponen</TableHead>
                                <TableHead className="text-right">Jumlah</TableHead>
                                <TableHead className="text-right">
                                    Fee / (Penalti)
                                </TableHead>
                                <TableHead className="text-right">Total</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {salary.components.map((component, index) => (
                                <TableRow key={index}>
                                    <TableCell>
                                        <ComponentName
                                            description={component.description}
                                            href={hrefOf(component.description)}
                                        />
                                    </TableCell>
                                    <TableCell className="text-right">
                                        {component.multiplier.toLocaleString("id-ID")}
                                    </TableCell>
                                    <TableCell className="text-right">
                                        {rupiah.format(component.amount)}
                                    </TableCell>
                                    <TableCell className="text-right font-medium">
                                        {rupiah.format(component.total)}
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>

                    <div className="border-t pt-4 space-y-4">
                        {salary.totalWithoutDebt !== salary.total && (
                            <div className="flex justify-between items-center">
                                <span className="text-base font-semibold sm:text-lg">Total Gaji (Tanpa Utang):</span>
                                <span className="text-base font-bold whitespace-nowrap sm:text-lg">
                                    {rupiah.format(salary.totalWithoutDebt)}
                                </span>
                            </div>
                        )}
                        <div className="flex justify-between items-center">
                            <span className="text-base font-semibold sm:text-lg">Total Gaji:</span>
                            <span className="text-base font-bold whitespace-nowrap sm:text-lg">
                                {rupiah.format(salary.total)}
                            </span>
                        </div>
                    </div>

                    {salary.extraInfos.length > 0 && (
                        <div className="border-t pt-4">
                            <h3 className="text-lg font-semibold mb-4">Informasi Tambahan</h3>
                            <Table>
                                <TableBody>
                                    {salary.extraInfos.map((extraInfo) => (
                                        <TableRow key={extraInfo.id}>
                                            <TableCell className="font-medium">
                                                {extraInfo.title}
                                            </TableCell>
                                            <TableCell className="text-right">
                                                {extraInfo.description}
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                    )}
                </div>
            </CardContent>
        </Card>
    )
}

function ComponentName({ description, href }: { description: string; href?: string }): React.ReactElement {
    if (!href) return <>{description}</>
    return (
        <Link href={href} className="text-link underline-offset-4 hover:underline print:no-underline">
            {description}
        </Link>
    )
}
