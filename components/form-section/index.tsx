import Link from "next/link"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export interface FormSectionProps {
    title: string
    // One line on what the fields are for (FR-24).
    description?: React.ReactNode
    children: React.ReactNode
    className?: string
}

// A group of fields with a short explanation: beside the fields from 768 px,
// above them on phones.
export function FormSection({
    title,
    description,
    children,
    className,
}: FormSectionProps): React.ReactElement {
    return (
        <section
            className={cn(
                "grid gap-4 border-b pb-8 last-of-type:border-b-0 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] md:gap-8",
                className,
            )}
        >
            <div className="flex flex-col gap-1">
                <h2 className="font-semibold">{title}</h2>
                {description && (
                    <p className="text-sm text-muted-foreground">
                        {description}
                    </p>
                )}
            </div>
            <div className="flex min-w-0 flex-col gap-6">{children}</div>
        </section>
    )
}

export interface FormActionsProps {
    // Where Batal goes: back to the list.
    cancelHref: string
    // The named save button, e.g. "Simpan perubahan" or "Tambah karyawan".
    saveLabel: string
    submitting?: boolean
}

// Batal, then the named save button, at the end of the form.
export function FormActions({
    cancelHref,
    saveLabel,
    submitting,
}: FormActionsProps): React.ReactElement {
    return (
        <div className="flex flex-col-reverse gap-3 border-t pt-6 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" asChild>
                <Link href={cancelHref}>Batal</Link>
            </Button>
            <Button type="submit" disabled={submitting}>
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {saveLabel}
            </Button>
        </div>
    )
}
