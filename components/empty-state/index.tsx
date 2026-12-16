import { cn } from "@/lib/utils"

export interface EmptyStateProps {
    // What happened, e.g. "Tidak ada faktur pada periode ini".
    title: React.ReactNode
    // Why, or what to try.
    description?: React.ReactNode
    // The one thing to do next: Reset filter, Coba lagi or a picker (FR-26).
    action?: React.ReactNode
    // "error" is announced to screen readers.
    tone?: "empty" | "error"
    icon?: React.ReactNode
    className?: string
}

export function EmptyState({
    title,
    description,
    action,
    tone = "empty",
    icon,
    className,
}: EmptyStateProps): React.ReactElement {
    return (
        <div
            role={tone === "error" ? "alert" : undefined}
            className={cn(
                "flex flex-col items-center gap-2 px-6 py-10 text-center",
                className,
            )}
        >
            {icon && <div className="text-muted-foreground">{icon}</div>}
            <p
                className={cn(
                    "font-medium",
                    tone === "error" && "text-destructive",
                )}
            >
                {title}
            </p>
            {description && (
                <p className="max-w-md text-sm text-muted-foreground">
                    {description}
                </p>
            )}
            {action && <div className="mt-2">{action}</div>}
        </div>
    )
}
