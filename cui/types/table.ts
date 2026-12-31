export type Alignment = "left" | "right"

export interface Table {
    header?: string[]
    rows: Row[]
    /**
     * Summary row rendered below the rows, e.g. the totals of the numeric
     * columns. Absent when the table has no summary.
     */
    footer?: React.ReactNode[]
    /**
     * Alignment of each column, by index, e.g. "right" for money. Absent
     * when every column is left-aligned.
     */
    align?: Alignment[]
}

export interface Row {
    id: string
    columns: React.ReactNode[]
    /** Short marks on the row, e.g. a returned invoice. */
    badges?: Badge[]
}

export type BadgeTone = "neutral" | "warning" | "danger"

export interface Badge {
    label: string
    tone: BadgeTone
}
