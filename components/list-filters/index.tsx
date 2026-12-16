"use client"

import { useId, useState } from "react"
import { SlidersHorizontal } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export interface ListFiltersProps {
    // The search box; always shown.
    search?: React.ReactNode
    // The filters. In one row with the search from 768 px (they wrap when
    // they do not fit); on phones behind Filter (FR-21).
    children: React.ReactNode
    // How many filters are set, shown on the phone's Filter button.
    activeCount?: number
    className?: string
}

export function ListFilters({
    search,
    children,
    activeCount = 0,
    className,
}: ListFiltersProps): React.ReactElement {
    const [open, setOpen] = useState(false)
    const id = useId()

    return (
        <div
            className={cn(
                "flex flex-wrap items-end gap-3 print:hidden",
                className,
            )}
        >
            {search && (
                <div className="min-w-0 flex-1 md:w-72 md:flex-none">
                    {search}
                </div>
            )}
            <Button
                type="button"
                variant="outline"
                aria-expanded={open}
                aria-controls={id}
                onClick={() => setOpen(!open)}
                className={cn("md:hidden", !search && "w-full")}
            >
                <SlidersHorizontal className="h-4 w-4" />
                Filter
                {activeCount > 0 && (
                    <span className="rounded-full bg-primary px-1.5 text-xs tabular-nums text-primary-foreground">
                        {activeCount}
                    </span>
                )}
            </Button>
            <div
                id={id}
                className={cn(
                    "w-full flex-col gap-3 md:contents",
                    open ? "flex" : "hidden",
                )}
            >
                {children}
            </div>
        </div>
    )
}
