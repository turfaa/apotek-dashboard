"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import StatisticsTable from "@/app/statistics/table"
import { SalesChart } from "@/app/statistics/sales-chart"
import { useSalesStatistics } from "@/lib/api/hooks"
import { rupiah } from "@/lib/rupiah"
import {
    SalesMetric,
    shortNumber,
    summarizeSales,
} from "@/lib/sales-summary"
import { cn } from "@/lib/utils"

interface MetricInfo {
    metric: SalesMetric
    name: string
    format: (value: number) => string
}

const metrics: MetricInfo[] = [
    { metric: "amount", name: "Nominal penjualan", format: rupiah.format },
    {
        metric: "count",
        name: "Banyak penjualan",
        format: (v) => v.toLocaleString("id-ID"),
    },
    {
        metric: "average",
        name: "Rata-rata per penjualan",
        format: rupiah.format,
    },
]

// Ringkasan (FR-16): three totals above one chart; choosing a total switches
// the chart. The daily table is below it, without tabs.
export default function ClientSide(): React.ReactElement {
    const { data, error, isLoading, retry } = useSalesStatistics()
    const [selected, setSelected] = useState<SalesMetric>("amount")

    if (error && !data) {
        return (
            <div
                role="alert"
                className="flex flex-col items-start gap-3 rounded-2xl border p-6"
            >
                <p className="font-semibold">Ringkasan penjualan gagal dimuat.</p>
                <p className="text-muted-foreground">{error.message}</p>
                <Button variant="outline" onClick={retry}>
                    Coba lagi
                </Button>
            </div>
        )
    }

    if (isLoading || !data) {
        return <ClientSideFallback />
    }

    const summary = summarizeSales(data.history, data.dailyHistory)
    const totals: Record<SalesMetric, number> = {
        amount: summary.amount,
        count: summary.count,
        average: summary.average,
    }
    const current = metrics.find((m) => m.metric === selected) ?? metrics[0]

    return (
        <div className="flex flex-col gap-6">
            <section
                aria-label="Ringkasan penjualan"
                className="overflow-hidden rounded-2xl border"
            >
                <div className="flex flex-wrap border-b">
                    {metrics.map((m) => {
                        const on = m.metric === selected
                        return (
                            <button
                                key={m.metric}
                                type="button"
                                aria-pressed={on}
                                onClick={() => setSelected(m.metric)}
                                className={cn(
                                    "flex min-w-[200px] flex-1 flex-col gap-1 border-b-[3px] px-5 pb-4 pt-[18px] text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                                    on
                                        ? "border-highlight bg-muted/50"
                                        : "border-transparent hover:bg-muted/30",
                                )}
                            >
                                <span className="text-muted-foreground">
                                    {m.name}
                                </span>
                                <span className="truncate text-2xl font-semibold tracking-tight tabular-nums md:text-[28px]">
                                    {m.format(totals[m.metric])}
                                </span>
                            </button>
                        )
                    })}
                </div>

                <SalesChart
                    summary={summary}
                    metric={current.metric}
                    metricName={current.name}
                    format={current.format}
                    formatShort={(v) =>
                        current.metric === "count"
                            ? v.toLocaleString("id-ID")
                            : shortNumber(v)
                    }
                />

                {summary.lastUpdated && (
                    <p className="border-t px-5 py-3 text-sm text-muted-foreground">
                        Terakhir diperbarui{" "}
                        {summary.lastUpdated.toLocaleString("id-ID")}
                    </p>
                )}
            </section>

            <section className="flex flex-col gap-3">
                <h2 className="text-lg font-semibold">Statistik harian</h2>
                <StatisticsTable statistics={data.dailyHistory} />
            </section>
        </div>
    )
}

function ClientSideFallback(): React.ReactElement {
    return (
        <div className="flex flex-col gap-6" aria-busy="true">
            <div className="overflow-hidden rounded-2xl border">
                <div className="flex flex-wrap border-b">
                    {metrics.map((m) => (
                        <div
                            key={m.metric}
                            className="flex min-w-[200px] flex-1 flex-col gap-2 px-5 py-4"
                        >
                            <span className="text-muted-foreground">
                                {m.name}
                            </span>
                            <Skeleton className="h-8 w-40" />
                        </div>
                    ))}
                </div>
                <div className="p-6">
                    <Skeleton className="h-56 w-full" />
                </div>
            </div>
        </div>
    )
}
