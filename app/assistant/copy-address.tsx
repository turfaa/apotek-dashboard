"use client"

import { Button } from "@/components/ui/button"
import { Check, Copy } from "lucide-react"
import { useState } from "react"

export function CopyAddress({ address }: { address: string }): React.ReactElement {
    const [copied, setCopied] = useState(false)

    async function copy(): Promise<void> {
        await navigator.clipboard.writeText(address)
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
    }

    return (
        <div className="flex flex-wrap items-center gap-2">
            <code className="break-all rounded-md border bg-muted px-3 py-2 text-sm">{address}</code>
            <Button variant="outline" className="h-11" onClick={copy}>
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copied ? "Tersalin" : "Salin"}
            </Button>
        </div>
    )
}
