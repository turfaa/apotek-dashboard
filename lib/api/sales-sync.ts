import { SalesSyncStatus, syncFinished } from "@/lib/sales-sync"
import { DumpError, getDump, startDump, waitForDump } from "@/lib/api/vmedis-dump"
import { DumpStatus, formatDumpRange } from "@/lib/vmedis-dump"

// On-demand sync of today's sales from Vmedis (vmedis-proxy-api
// /v1/sales/dump, without dates). The proxy dumps them in the background;
// the browser polls until the run stops.

// The proxy gives a run of one day at most 5 minutes; stop polling a little after.
const POLL_TIMEOUT_MS = 6 * 60_000

export class SalesSyncError extends Error {
    constructor(message: string) {
        super(message)
        this.name = "SalesSyncError"
    }
}

const toSync = (s: DumpStatus): SalesSyncStatus => ({
    running: s.running,
    startedAt: s.startedAt,
    lastSyncedAt: s.lastSyncedAt,
})

export async function getSalesSync(signal?: AbortSignal): Promise<SalesSyncStatus> {
    return toSync(await getDump("sales", signal))
}

// Syncs today's sales and resolves with when they were last dumped once the
// run is over. Rejects with SalesSyncError if the run failed, was stopped,
// took too long or another run (over other dates) is going on.
export async function syncSales(signal?: AbortSignal): Promise<string> {
    let started: DumpStatus
    try {
        started = await startDump("sales", undefined, signal)
    } catch (error) {
        if (error instanceof DumpError && error.status?.running) {
            const range = formatDumpRange(error.status.from, error.status.until)
            throw new SalesSyncError(
                `Penjualan ${range} sedang diambil dari Vmedis. Tunggu selesai, atau hentikan dari Daftar Penjualan.`,
            )
        }
        if (error instanceof DumpError) throw new SalesSyncError(error.message)
        throw error
    }

    let final = started
    if (started.running) {
        try {
            final = await waitForDump("sales", signal, undefined, Date.now() + POLL_TIMEOUT_MS)
        } catch (error) {
            if (error instanceof DumpError) throw new SalesSyncError(error.message)
            throw error
        }
    }

    const syncedAt = syncFinished(toSync(started), toSync(final))
    if (syncedAt === null) {
        throw new SalesSyncError(
            final.lastRun?.outcome === "stopped"
                ? "Pengambilan penjualan dihentikan. Coba lagi."
                : "Gagal mengambil penjualan dari Vmedis. Coba lagi.",
        )
    }
    return syncedAt
}
