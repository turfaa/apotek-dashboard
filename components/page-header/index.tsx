import { PrintAction } from "@/components/page-header/print-action"
import { cn } from "@/lib/utils"
import { ChevronLeft } from "lucide-react"
import Link from "next/link"

export interface PageHeaderProps {
    title: React.ReactNode
    description?: React.ReactNode
    // A link back to the list, for detail and form pages.
    back?: { href: string; label: string }
    // Shown on the right, before Cetak.
    actions?: React.ReactNode
    // Below the title row: pickers that also show in printouts.
    children?: React.ReactNode
    // Offer Cetak (ADMIN and STAFF only). Off for Buat Pesanan.
    print?: boolean
    className?: string
}

// The one page header (FR-8): title, short description, and actions on the
// right. In printouts only the title and children (e.g. the chosen dates)
// remain: the description is for the screen.
export function PageHeader({
    title,
    description,
    back,
    actions,
    children,
    print = true,
    className,
}: PageHeaderProps): React.ReactElement {
    return (
        <header className={cn("mb-6 flex flex-col gap-3", className)}>
            {back && (
                <Link
                    href={back.href}
                    className="inline-flex w-fit items-center gap-1 rounded-sm text-sm font-medium text-link hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring print:hidden"
                >
                    <ChevronLeft className="size-4" aria-hidden />
                    {back.label}
                </Link>
            )}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex min-w-0 flex-col gap-1">
                    <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
                        {title}
                    </h1>
                    {description && (
                        <p className="text-muted-foreground print:hidden">
                            {description}
                        </p>
                    )}
                </div>
                {(actions || print) && (
                    <div className="flex flex-wrap items-center gap-2 sm:justify-end print:hidden">
                        {actions}
                        {print && <PrintAction />}
                    </div>
                )}
            </div>
            {children}
        </header>
    )
}
