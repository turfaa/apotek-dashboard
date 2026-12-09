import React from "react"
import { Stat } from "../types"
import { Skeleton } from "@/components/ui/skeleton"

export interface StatsProps {
    stats: Stat[]
}

/** Renders figures as a grid of cards: two per row on phones, four on wider screens. */
export default function Stats({ stats }: StatsProps): React.ReactElement {
    return (
        <section
            aria-label="Ringkasan"
            className="grid grid-cols-2 lg:grid-cols-4 gap-3"
        >
            {stats.map((stat) => (
                <div
                    key={stat.label}
                    className="rounded-lg border p-4 flex flex-col gap-1 min-w-0"
                >
                    <span className="text-sm text-muted-foreground">
                        {stat.label}
                    </span>
                    <span className="text-lg sm:text-2xl font-semibold tabular-nums break-words">
                        {stat.value}
                    </span>
                    {stat.sub && (
                        <span className="text-xs text-muted-foreground">
                            {stat.sub}
                        </span>
                    )}
                </div>
            ))}
        </section>
    )
}

export function StatsFallback({
    count = 4,
}: {
    count?: number
}): React.ReactElement {
    return (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {Array.from({ length: count }).map((_, i) => (
                <div key={i} className="rounded-lg border p-4 flex flex-col gap-2">
                    <Skeleton className="h-4 w-24" />
                    <Skeleton className="h-7 w-32" />
                    <Skeleton className="h-3 w-16" />
                </div>
            ))}
        </div>
    )
}
