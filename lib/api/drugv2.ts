import { fetchAPI } from "@/lib/api/base"
import { LabeledValue } from "@/cui/types"
import { Session } from "next-auth"

export interface DrugsResponse {
    drugs: Drug[]
}

export interface Drug {
    vmedisCode: string
    name: string
    sections: Section[]
}

export interface Section {
    title: string
    rows: string[]
}

export async function getDrugs(
    session?: Session | null,
): Promise<DrugsResponse> {
    return fetchAPI(
        "GET",
        "/drugs",
        null,
        {
            next: {
                revalidate: 0, // Don't cache, always revalidate.
            },
        },
        {
            version: "v2",
            session: session,
        },
    )
}

// GET /v2/drugs?format=columns: one row per drug with a value per price
// column. The backend decides which columns and details each role gets, so
// the page renders what it is sent and has no price names or role checks.
export interface DrugPriceListResponse {
    priceColumns: string[]
    drugs: DrugPriceRow[]
}

export interface DrugPriceRow {
    vmedisCode: string
    name: string
    // One entry per unit, smallest first.
    prices: UnitPrices[]
    stock: DrugStock
    // Extra lines, e.g. Stok Minimum. Empty for most roles.
    details: LabeledValue[]
}

export interface UnitPrices {
    unit: string
    // What the unit holds, e.g. "isi 10 Strip"; empty for the smallest unit.
    unitDetail: string
    // One per item of priceColumns, in the same order.
    values: string[]
}

export interface DrugStock {
    text: string
    // "danger" when the drug is out of stock.
    tone: "normal" | "danger"
}

export async function getDrugPriceList(
    session?: Session | null,
): Promise<DrugPriceListResponse> {
    return fetchAPI(
        "GET",
        "/drugs?format=columns",
        null,
        { next: { revalidate: 0 } },
        { version: "v2", session: session },
    )
}
