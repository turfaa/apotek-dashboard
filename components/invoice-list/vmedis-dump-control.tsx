"use client"

import React, { useEffect, useEffectEvent, useRef, useState } from "react"
import { Loader2, RefreshCw, Square } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { DumpError, getDump, startDump, stopDump, waitForDump } from "@/lib/api/vmedis-dump"
import { DumpKind, DumpStatus, formatDumpRange, runOutcome, runsOver } from "@/lib/vmedis-dump"

const nouns: Record<DumpKind, string> = {
    sales: "penjualan",
    "sale-returns": "retur penjualan",
    procurements: "pembelian",
}

export interface VmedisDumpControlProps {
    kind: DumpKind
    /** The page's dates (YYYY-MM-DD), which a new dump takes. */
    from: string
    until: string
    /** Called when a dump ended, so the page reloads its data. */
    onDumped: () => void
}

// Ambil ulang dari Vmedis: dumps the page's dates from Vmedis now, shows the
// running dump (whoever started it, whatever its dates) and stops it.
export function VmedisDumpControl({ kind, from, until, onDumped }: VmedisDumpControlProps): React.ReactElement {
    const noun = nouns[kind]
    const [status, setStatus] = useState<DumpStatus | null>(null)
    const [busy, setBusy] = useState<"starting" | "stopping" | null>(null)
    const watching = useRef<AbortController | null>(null)

    const report = (started: DumpStatus, final: DumpStatus) => {
        const result = runOutcome(started, final)
        const range = formatDumpRange(started.from, started.until)
        if (result?.outcome === "succeeded") {
            toast.success(`Data ${noun} ${range} sudah diambil dari Vmedis`)
        } else if (result?.outcome === "stopped") {
            toast(`Pengambilan ${noun} ${range} dihentikan`, {
                description: "Data yang sudah terambil tetap tersimpan.",
            })
        } else {
            toast.error(`Gagal mengambil ${noun} ${range} dari Vmedis`, {
                description: result?.error,
            })
        }
        onDumped()
    }

    // Polls the running dump until it ends, then tells how it went.
    const follow = async (started: DumpStatus) => {
        watching.current?.abort()
        const controller = new AbortController()
        watching.current = controller
        try {
            const final = await waitForDump(kind, controller.signal, setStatus)
            setStatus(final)
            report(started, final)
        } catch (error) {
            if (controller.signal.aborted) return
            console.error(`Failed to follow the ${kind} dump:`, error)
            toast.error(`Status pengambilan ${noun} tidak dapat dimuat`, {
                description: error instanceof Error ? error.message : undefined,
            })
        } finally {
            if (watching.current === controller) watching.current = null
        }
    }

    // A dump may already run (started by someone else, or before a reload).
    const resume = useEffectEvent((signal: AbortSignal) => {
        getDump(kind, signal)
            .then((s) => {
                setStatus(s)
                if (s.running) void follow(s)
            })
            .catch(() => {})
    })
    useEffect(() => {
        const controller = new AbortController()
        resume(controller.signal)
        return () => {
            controller.abort()
            watching.current?.abort()
        }
    }, [])

    const start = async () => {
        setBusy("starting")
        try {
            const s = await startDump(kind, { from, until })
            setStatus(s)
            if (s.running) {
                void follow(s)
            } else {
                toast.success(`Data ${noun} ${formatDumpRange(from, until)} baru saja diambil dari Vmedis`)
                onDumped()
            }
        } catch (error) {
            if (error instanceof DumpError && error.status?.running) {
                // Another run, over other dates: show it, so it can be stopped.
                setStatus(error.status)
                toast.error(`Pengambilan ${noun} ${formatDumpRange(error.status.from, error.status.until)} sedang berjalan`, {
                    description: "Tunggu selesai, atau hentikan dulu.",
                })
                void follow(error.status)
            } else {
                console.error(`Failed to start the ${kind} dump:`, error)
                toast.error(`Gagal memulai pengambilan ${noun}`, {
                    description: error instanceof Error ? error.message : undefined,
                })
            }
        } finally {
            setBusy(null)
        }
    }

    const stop = async () => {
        setBusy("stopping")
        try {
            setStatus(await stopDump(kind))
        } catch (error) {
            console.error(`Failed to stop the ${kind} dump:`, error)
            toast.error(`Gagal menghentikan pengambilan ${noun}`, {
                description: error instanceof Error ? error.message : undefined,
            })
        } finally {
            setBusy(null)
        }
    }

    const running = status?.running === true
    const stopping = busy === "stopping" || status?.stopRequested === true
    const pageRange = formatDumpRange(from, until)

    return (
        <section
            aria-label="Ambil dari Vmedis"
            aria-live="polite"
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm"
        >
            {running && status ? (
                <>
                    <span className="flex items-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                        <span>
                            {stopping ? "Menghentikan" : "Mengambil"} {noun}{" "}
                            {formatDumpRange(status.from, status.until)} dari Vmedis…
                            {!runsOver(status, from, until) && (
                                <span className="text-muted-foreground"> (bukan tanggal halaman ini)</span>
                            )}
                        </span>
                    </span>
                    <Button variant="outline" size="sm" onClick={() => void stop()} disabled={stopping}>
                        <Square aria-hidden />
                        {stopping ? "Menghentikan…" : "Hentikan"}
                    </Button>
                </>
            ) : (
                <>
                    <span className="text-muted-foreground">
                        Data {noun} {pageRange} kurang lengkap? Ambil ulang dari Vmedis.
                    </span>
                    <Button variant="outline" size="sm" onClick={() => void start()} disabled={busy !== null}>
                        {busy === "starting" ? (
                            <Loader2 className="animate-spin" aria-hidden />
                        ) : (
                            <RefreshCw aria-hidden />
                        )}
                        Ambil {pageRange} dari Vmedis
                    </Button>
                </>
            )}
        </section>
    )
}
