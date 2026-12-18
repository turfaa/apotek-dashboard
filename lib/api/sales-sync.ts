import { SalesSyncStatus, syncFinished } from "@/lib/sales-sync"

// On-demand sync of today's sales from Vmedis (vmedis-proxy-api
// /v1/sales/dump). The proxy dumps them in the background; the browser polls
// until the run stops.

const POLL_INTERVAL_MS = 2_000
// The proxy gives a run at most 5 minutes; stop polling a little after.
const POLL_TIMEOUT_MS = 6 * 60_000

export class SalesSyncError extends Error {
    constructor(message: string) {
        super(message)
        this.name = "SalesSyncError"
    }
}

async function call(method: "GET" | "POST", signal?: AbortSignal): Promise<SalesSyncStatus> {
    const res = await fetch("/api/sales/dump", { method, signal })
    const data = await res.json().catch(() => null)
    if (!res.ok || data === null) {
        throw new SalesSyncError(`Server menjawab ${res.status}`)
    }
    return {
        running: Boolean(data.running),
        startedAt: data.startedAt ?? null,
        lastSyncedAt: data.lastSyncedAt ?? null,
    }
}

export function getSalesSync(signal?: AbortSignal): Promise<SalesSyncStatus> {
    return call("GET", signal)
}

// Syncs today's sales and resolves with when they were last dumped once the
// run is over. Rejects with SalesSyncError if the run failed or took too long.
export async function syncSales(signal?: AbortSignal): Promise<string> {
    const started = await call("POST", signal)
    const deadline = Date.now() + POLL_TIMEOUT_MS

    let status = started
    while (status.running) {
        if (Date.now() > deadline) {
            throw new SalesSyncError("Pembaruan terlalu lama. Coba lagi nanti.")
        }
        await sleep(POLL_INTERVAL_MS, signal)
        status = await call("GET", signal)
    }

    const syncedAt = syncFinished(started, status)
    if (syncedAt === null) {
        throw new SalesSyncError("Gagal mengambil penjualan dari Vmedis. Coba lagi.")
    }
    return syncedAt
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
    return new Promise((resolve, reject) => {
        if (signal?.aborted) {
            reject(signal.reason)
            return
        }
        const timer = setTimeout(resolve, ms)
        signal?.addEventListener(
            "abort",
            () => {
                clearTimeout(timer)
                reject(signal.reason)
            },
            { once: true },
        )
    })
}
