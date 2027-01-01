import { fetchAPI } from "@/lib/api/base"
import { buildDateRangeQueryParams } from "@/lib/api/common"
import { Drug } from "@/lib/api/drug"

export interface SoldDrugsResponse {
    drugs: SoldDrug[]
}

export interface SoldDrug {
    drug: Drug
    occurrences: number
    totalAmount: number
    // The drug's returned lines, of the returns made in the same range
    // whenever it was sold. Null (or missing, from an older backend) when the
    // range starts before 2026-01-01, whose returns aren't known.
    returnOccurrences?: number | null
    returnAmount?: number | null
}

export async function getSoldDrugs(
    from?: string,
    until?: string,
): Promise<SoldDrugsResponse> {
    return await fetchAPI<SoldDrugsResponse>(
        "GET",
        `/sales/drugs?${buildDateRangeQueryParams(from, until)}`,
        null,
        {
            next: {
                revalidate: 0, // Always revalidate.
            },
        },
    )
}
