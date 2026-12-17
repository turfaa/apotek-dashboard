// Numbers for Ringkasan (FR-16): the three totals and one bar per hour or day.
//
// The backend's `history` is pulled about hourly and is cumulative within a
// day; `dailyHistory` has one entry per day with that day's totals. As before
// the redesign, a range with at most 24 pulls is shown per pull (one day),
// and a longer range per day.

export interface SalesPoint {
    pulledAt: Date
    totalSales: number
    numberOfSales: number
}

export type SalesMetric = "amount" | "count" | "average"

export interface SalesBucket {
    at: Date
    // Sales since the previous bucket of the same day (or the whole day).
    amount: number
    count: number
}

export interface SalesSummary {
    unit: "hour" | "day"
    buckets: SalesBucket[]
    amount: number
    count: number
    average: number
    lastUpdated?: Date
}

const MAX_HOURLY_POINTS = 24

function sameDay(a: Date, b: Date): boolean {
    return a.toDateString() === b.toDateString()
}

export function summarizeSales(
    history: SalesPoint[],
    dailyHistory: SalesPoint[],
): SalesSummary {
    const source = history.length <= MAX_HOURLY_POINTS ? history : dailyHistory

    // Every point is a bucket, also when it equals the one before: with bars a
    // missing hour or day between others would look like no sales.
    const buckets = source.map((point, i): SalesBucket => {
        const previous = source[i - 1]
        const continues = previous && sameDay(previous.pulledAt, point.pulledAt)
        return {
            at: point.pulledAt,
            amount: Math.max(
                0,
                continues
                    ? point.totalSales - previous.totalSales
                    : point.totalSales,
            ),
            count: Math.max(
                0,
                continues
                    ? point.numberOfSales - previous.numberOfSales
                    : point.numberOfSales,
            ),
        }
    })

    // The totals add each day's last (cumulative) point, so a clamped
    // negative step can't change them.
    let amount = 0
    let count = 0
    source.forEach((point, i) => {
        const next = source[i + 1]
        if (!next || !sameDay(point.pulledAt, next.pulledAt)) {
            amount += point.totalSales
            count += point.numberOfSales
        }
    })

    const unit =
        source.length < 2 || sameDay(source[0].pulledAt, source[1].pulledAt)
            ? "hour"
            : "day"

    return {
        unit,
        buckets: unit === "hour" ? trimEmptyEnds(buckets) : buckets,
        amount,
        count,
        average: average(amount, count),
        lastUpdated: source[source.length - 1]?.pulledAt,
    }
}

// The hours before the first sale and after the last one are left out. Empty
// hours in between stay, as 0. Trimmed on the number of sales, so every
// metric shows the same hours.
function trimEmptyEnds(buckets: SalesBucket[]): SalesBucket[] {
    const hasSales = (b: SalesBucket) => b.count > 0
    const first = buckets.findIndex(hasSales)
    return first === -1
        ? []
        : buckets.slice(first, buckets.findLastIndex(hasSales) + 1)
}

export function average(amount: number, count: number): number {
    return count === 0 ? 0 : amount / count
}

export function bucketValue(bucket: SalesBucket, metric: SalesMetric): number {
    switch (metric) {
        case "amount":
            return bucket.amount
        case "count":
            return bucket.count
        case "average":
            return average(bucket.amount, bucket.count)
    }
}

// "07.00" for an hour, "Rab, 9 Des" for a day.
export function bucketLabel(at: Date, unit: "hour" | "day"): string {
    return unit === "hour"
        ? at.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })
        : at.toLocaleDateString("id-ID", {
            weekday: "short",
            day: "numeric",
            month: "short",
        })
}

// Short values for bar labels and the axis: "1,2 jt", "420 rb", "14".
export function shortNumber(value: number): string {
    const format = (v: number) =>
        v.toLocaleString("id-ID", { maximumFractionDigits: 1 })
    if (Math.abs(value) >= 1_000_000) return `${format(value / 1_000_000)} jt`
    if (Math.abs(value) >= 1_000) return `${format(value / 1_000)} rb`
    return format(Math.round(value))
}
