"use client"

import { useShell } from "@/app/shell-context"
import { Button } from "@/components/ui/button"
import { usePrintMode } from "@/lib/print-mode"
import { Printer } from "lucide-react"

// Cetak: prints the page through ?print=true (see app/print-trigger.tsx).
// Offered where the old top bar offered Print: ADMIN and STAFF only.
export function PrintAction(): React.ReactElement | null {
    const { canPrint } = useShell()
    const { isPrintMode, setPrintMode } = usePrintMode()

    if (!canPrint || isPrintMode) {
        return null
    }

    return (
        <Button variant="outline" onClick={() => setPrintMode(true)}>
            <Printer className="mr-2 h-4 w-4" aria-hidden />
            Cetak
        </Button>
    )
}
