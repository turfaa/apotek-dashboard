"use client"

import { Button } from "@/components/ui/button"
import type { ApprovalFile, Decided } from "@/lib/api/assistant"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { toast } from "sonner"

// Saves a file made by the approved action. It comes only in the answer to
// approving, so it is saved right away; it can't be fetched again.
function saveFile(file: ApprovalFile): void {
    const bytes = Uint8Array.from(atob(file.content), (c) => c.charCodeAt(0))
    const url = URL.createObjectURL(new Blob([bytes], { type: file.contentType || "application/octet-stream" }))
    const a = document.createElement("a")
    a.href = url
    a.download = file.name
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

export function DecideForm({
    id,
    pending,
    canDecide,
    approveLabel,
}: {
    id: string
    pending: boolean
    canDecide: boolean
    approveLabel: string
}): React.ReactElement {
    const [busy, setBusy] = useState<"approve" | "reject" | null>(null)
    const [file, setFile] = useState<ApprovalFile | null>(null)
    const router = useRouter()

    async function decide(decision: "approve" | "reject"): Promise<void> {
        setBusy(decision)
        try {
            const res = await fetch(`/api/assistant/approvals/${encodeURIComponent(id)}/${decision}`, { method: "POST" })
            const body = (await res.json().catch(() => null)) as (Decided & { message?: string }) | null
            if (!res.ok || !body?.approval) {
                toast.error(body?.message ?? "Gagal. Muat ulang halaman ini lalu coba lagi.")
                return
            }
            const status = body.approval.status
            if (status === "succeeded") {
                toast.success(decision === "approve" ? "Disetujui dan dijalankan." : "Ditolak.")
            } else if (status === "rejected") {
                toast.success("Ditolak. Tidak ada yang diubah.")
            } else if (status === "unknown") {
                toast.warning("Hasilnya tidak pasti. Periksa di dasbor sebelum mencoba lagi.")
            } else {
                toast.error(body.approval.outcome || "Gagal. Tidak ada yang diubah.")
            }
            if (body.file) {
                setFile(body.file)
                saveFile(body.file)
            }
            router.refresh()
        } catch {
            toast.error("Gagal menghubungi server. Muat ulang halaman ini untuk melihat statusnya.")
        } finally {
            setBusy(null)
        }
    }

    return (
        <div className="flex flex-col gap-3">
            {file && (
                <Button variant="outline" className="h-11" onClick={() => saveFile(file)}>
                    Unduh lagi {file.name}
                </Button>
            )}
            {pending && (
                <div className="flex flex-col gap-2 sm:flex-row-reverse">
                    <Button
                        className="h-11 sm:flex-1"
                        disabled={!canDecide || busy !== null}
                        onClick={() => decide("approve")}
                    >
                        {busy === "approve" ? "Menjalankan..." : approveLabel}
                    </Button>
                    <Button
                        variant="outline"
                        className="h-11 sm:flex-1"
                        disabled={!canDecide || busy !== null}
                        onClick={() => decide("reject")}
                    >
                        {busy === "reject" ? "Menolak..." : "Tolak"}
                    </Button>
                </div>
            )}
        </div>
    )
}
