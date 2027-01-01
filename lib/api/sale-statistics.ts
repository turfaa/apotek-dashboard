import { fetchAPI } from "@/lib/api/base"
import { buildDateRangeQueryParams } from "@/lib/api/common"

export interface SalesStatisticsResponse {
    history: SalesStatistics[]
    dailyHistory: SalesStatistics[]
}

export interface SalesStatistics {
    pulledAt: Date
    totalSales: number
    numberOfSales: number
    // Returns made on the day, up to pulledAt (all of them in dailyHistory).
    // Null before the first date whose returns are copied (2026-01-01), and
    // from a backend that doesn't send them.
    totalReturns: number | null
    numberOfReturns: number | null
}

interface UnderlyingSalesStatisticsResponse {
    history: UnderlyingSalesStatistics[]
    dailyHistory: UnderlyingSalesStatistics[]
}

interface UnderlyingSalesStatistics {
    pulledAt: string
    totalSales: number
    numberOfSales: number
    totalReturns?: number | null
    numberOfReturns?: number | null
}

function toSalesStatistics(item: UnderlyingSalesStatistics): SalesStatistics {
    return {
        pulledAt: new Date(item.pulledAt),
        totalSales: item.totalSales,
        numberOfSales: item.numberOfSales,
        totalReturns: item.totalReturns ?? null,
        numberOfReturns: item.numberOfReturns ?? null,
    }
}

export async function getSalesStatistics(
    from?: string,
    until?: string,
): Promise<SalesStatisticsResponse> {
    const underlying = await fetchAPI<UnderlyingSalesStatisticsResponse>(
        "GET",
        `/sales/statistics?${buildDateRangeQueryParams(from, until)}`,
        null,
        {
            next: {
                revalidate: 0, // Don't cache, always revalidate.
            },
        },
    )

    return {
        history: underlying.history.map(toSalesStatistics),
        dailyHistory: underlying.dailyHistory.map(toSalesStatistics),
    }
}
