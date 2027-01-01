"use client"

import {
    BarElement,
    CategoryScale,
    Chart,
    LinearScale,
    Tooltip,
} from "chart.js"
import ChartDataLabels from "chartjs-plugin-datalabels"
import { Bar } from "react-chartjs-2"
import {
    bucketLabel,
    bucketValue,
    SalesMetric,
    SalesSummary,
} from "@/lib/sales-summary"

Chart.register(BarElement, CategoryScale, LinearScale, Tooltip, ChartDataLabels)

// The logo blue (--chart-1). Lime is never used for chart marks.
const BAR_COLOR = "#2C5A9E"
// Below this width per bar, values move to the tooltip.
const MIN_LABEL_WIDTH = 52

export interface SalesChartProps {
    summary: SalesSummary
    metric: SalesMetric
    metricName: string
    format: (value: number) => string
    formatShort: (value: number) => string
}

export function SalesChart({
    summary,
    metric,
    metricName,
    format,
    formatShort,
}: SalesChartProps): React.ReactElement {
    const labels = summary.buckets.map((b) => bucketLabel(b.at, summary.unit))
    const values = summary.buckets.map((b) => bucketValue(b, metric))
    const per = summary.unit === "hour" ? "per jam" : "per hari"
    const description = `${metricName} ${per}: ${labels
        .map((label, i) => {
            const value = values[i]
            return `${label} ${value === null ? "—" : format(value)}`
        })
        .join(", ")}`

    if (values.length === 0) {
        return (
            <p className="px-6 py-16 text-center text-muted-foreground">
                Belum ada penjualan pada rentang ini.
            </p>
        )
    }

    return (
        <div className="relative h-72 px-4 pb-3 pt-7 md:px-6">
            <Bar
                aria-label={description}
                role="img"
                data={{
                    labels,
                    datasets: [
                        {
                            label: metricName,
                            data: values,
                            backgroundColor: BAR_COLOR,
                            // Rounds the bar's end: the top, or the bottom of
                            // a negative net bar.
                            borderRadius: 8,
                            borderSkipped: "start",
                            maxBarThickness: 72,
                        },
                    ],
                }}
                options={{
                    responsive: true,
                    maintainAspectRatio: false,
                    animation: false,
                    layout: { padding: { top: 20 } },
                    scales: {
                        x: { grid: { display: false } },
                        y: {
                            beginAtZero: true,
                            ticks: { callback: (v) => formatShort(Number(v)) },
                        },
                    },
                    plugins: {
                        legend: { display: false },
                        tooltip: {
                            callbacks: {
                                label: (ctx) => format(Number(ctx.raw)),
                            },
                        },
                        datalabels: {
                            display: (ctx) =>
                                ctx.chart.chartArea.width / values.length >=
                                MIN_LABEL_WIDTH,
                            anchor: "end",
                            align: "end",
                            offset: 2,
                            color: "#1C1640",
                            font: { weight: 500, size: 12 },
                            formatter: (v: number) => formatShort(v),
                        },
                    },
                    locale: "id-ID",
                }}
            />
        </div>
    )
}
