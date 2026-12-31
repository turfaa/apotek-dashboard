import React from "react"
import { cn } from "@/lib/utils"
import { Badge, BadgeTone } from "../types"

const tones: Record<BadgeTone, string> = {
    neutral: "border-border bg-muted text-muted-foreground",
    warning:
        "border-amber-500/40 bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200",
    danger: "border-destructive/40 bg-destructive/10 text-destructive",
}

/** A row's short marks, e.g. "Retur Rp 12.000" on a returned invoice. */
export default function RowBadges({
    badges,
    className,
}: {
    badges?: Badge[]
    className?: string
}): React.ReactElement | null {
    if (!badges || badges.length === 0) return null
    return (
        <span className={cn("inline-flex flex-wrap gap-1", className)}>
            {badges.map((badge) => (
                <span
                    key={badge.label}
                    className={cn(
                        "inline-flex items-center whitespace-nowrap rounded-md border px-1.5 py-0.5 text-xs font-medium",
                        tones[badge.tone] ?? tones.neutral,
                    )}
                >
                    {badge.label}
                </span>
            ))}
        </span>
    )
}
