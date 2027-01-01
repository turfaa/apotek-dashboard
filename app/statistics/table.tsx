import { SalesStatistics } from "@/lib/api/sale-statistics"
import { average } from "@/lib/sales-summary"
import { rupiah } from "@/lib/rupiah"
import { cn } from "@/lib/utils"

export interface StatisticsTableProps {
    statistics: SalesStatistics[]
}

const cell = "h-10 px-4 border-b tabular-nums"
const head = "h-10 px-4 border-b font-medium text-muted-foreground bg-muted/50"
const foot = "h-10 px-4 font-semibold tabular-nums bg-muted/50"

export default function StatisticsTable({
    statistics,
}: StatisticsTableProps): React.ReactElement {
    const totalSales = statistics.reduce((a, b) => a + b.totalSales, 0)
    const numberOfSales = statistics.reduce((a, b) => a + b.numberOfSales, 0)
    // Unknown (—) when any day's returns are, before 2026-01-01.
    const totalReturns = statistics.reduce<number | null>(
        (a, b) => (a === null || b.totalReturns === null ? null : a + b.totalReturns),
        0,
    )

    if (statistics.length === 0) {
        return (
            <p className="rounded-xl border px-4 py-8 text-center text-muted-foreground">
                Belum ada penjualan pada rentang ini.
            </p>
        )
    }

    return (
        <div className="overflow-x-auto rounded-xl border">
            <table className="w-full min-w-[760px] border-separate border-spacing-0 text-sm">
                <thead>
                    <tr>
                        <th scope="col" className={cn(head, "w-12 text-left")}>
                            No
                        </th>
                        <th scope="col" className={cn(head, "text-left")}>
                            Tanggal
                        </th>
                        <th scope="col" className={cn(head, "text-right")}>
                            Banyak penjualan
                        </th>
                        <th scope="col" className={cn(head, "text-right")}>
                            Total penjualan
                        </th>
                        <th scope="col" className={cn(head, "text-right")}>
                            Rata-rata per penjualan
                        </th>
                        <th scope="col" className={cn(head, "text-right")}>
                            Retur
                        </th>
                        <th scope="col" className={cn(head, "text-right")}>
                            Penjualan bersih
                        </th>
                    </tr>
                </thead>

                <tbody>
                    {statistics.map((statistic, index) => (
                        <tr key={statistic.pulledAt.toISOString()}>
                            <td className={cn(cell, "text-muted-foreground")}>
                                {index + 1}
                            </td>
                            <th
                                scope="row"
                                className={cn(cell, "text-left font-medium")}
                            >
                                {statistic.pulledAt.toLocaleDateString(
                                    "id-ID",
                                    {
                                        weekday: "short",
                                        day: "numeric",
                                        month: "short",
                                        year: "numeric",
                                    },
                                )}
                            </th>
                            <td className={cn(cell, "text-right")}>
                                {statistic.numberOfSales.toLocaleString(
                                    "id-ID",
                                )}
                            </td>
                            <td className={cn(cell, "text-right")}>
                                {rupiah.format(statistic.totalSales)}
                            </td>
                            <td className={cn(cell, "text-right")}>
                                {rupiah.format(
                                    average(
                                        statistic.totalSales,
                                        statistic.numberOfSales,
                                    ),
                                )}
                            </td>
                            <td className={cn(cell, "text-right")}>
                                {formatReturns(statistic.totalReturns)}
                            </td>
                            <td className={cn(cell, "text-right")}>
                                {formatNet(
                                    statistic.totalSales,
                                    statistic.totalReturns,
                                )}
                            </td>
                        </tr>
                    ))}
                </tbody>

                <tfoot>
                    <tr>
                        <th
                            scope="row"
                            colSpan={2}
                            className={cn(foot, "text-left")}
                        >
                            Total
                        </th>
                        <td className={cn(foot, "text-right")}>
                            {numberOfSales.toLocaleString("id-ID")}
                        </td>
                        <td className={cn(foot, "text-right")}>
                            {rupiah.format(totalSales)}
                        </td>
                        <td className={cn(foot, "text-right")}>
                            {rupiah.format(average(totalSales, numberOfSales))}
                        </td>
                        <td className={cn(foot, "text-right")}>
                            {formatReturns(totalReturns)}
                        </td>
                        <td className={cn(foot, "text-right")}>
                            {formatNet(totalSales, totalReturns)}
                        </td>
                    </tr>
                </tfoot>
            </table>
        </div>
    )
}

// A day's returns, shown as a deduction; "—" when unknown.
function formatReturns(returns: number | null): string {
    if (returns === null) return "—"
    return returns === 0 ? rupiah.format(0) : rupiah.format(-returns)
}

function formatNet(sales: number, returns: number | null): string {
    return returns === null ? "—" : rupiah.format(sales - returns)
}
