import { Option } from "./form"
import { Table } from "./table"

/** A single figure shown as a card, e.g. a period total. */
export interface Stat {
    label: string
    value: string
    sub?: string
}

/** One labeled value of a record, e.g. a field of an invoice header. */
export interface LabeledValue {
    label: string
    value: string
    emphasis?: boolean
}

/**
 * A multi-select filter of a list. `id` is the query parameter its selected
 * values are sent in, once per value.
 */
export interface Filter {
    id: string
    label: string
    options: Option[]
}

export interface Pagination {
    page: number
    pageSize: number
    total: number
}

/**
 * One page of a searchable, filterable list, with figures computed over every
 * matching record, not only the page.
 */
export interface FilteredList {
    summary: Stat[]
    table: Table
    filters: Filter[]
    pagination: Pagination
    /** When the data was last refreshed from its source, RFC 3339. */
    lastUpdatedAt?: string
    /** The list covers today and the data is older than expected. */
    stale: boolean
}

/** The detail of one record of a list: header, lines and total breakdown. */
export interface RecordDetail {
    id: string
    title: string
    /** The record's date, YYYY-MM-DD. */
    date: string
    meta: LabeledValue[]
    items: Table
    totals: LabeledValue[]
}
