import { DumpKind, DumpStatus, dumpPaths, parseDumpStatus } from "@/lib/vmedis-dump"

// Browser calls to the on-demand dumps (see lib/vmedis-dump.ts), through the
// /api/{sales,sales/returns,procurements}/dump rewrites.

const POLL_INTERVAL_MS = 2_000

export class DumpError extends Error {
    // The status that came with the error: on 409, the other run.
    readonly status: DumpStatus | null
    readonly httpStatus: number

    constructor(message: string, httpStatus: number, status: DumpStatus | null = null) {
        super(message)
        this.name = "DumpError"
        this.httpStatus = httpStatus
        this.status = status
    }
}

async function call(
    kind: DumpKind,
    method: "GET" | "POST" | "DELETE",
    query?: URLSearchParams,
    signal?: AbortSignal,
): Promise<DumpStatus> {
    const qs = query && query.size > 0 ? `?${query}` : ""
    const res = await fetch(`${dumpPaths[kind]}${qs}`, { method, signal })
    const data = (await res.json().catch(() => null)) as Record<string, unknown> | null
    if (res.status === 409 && data !== null) {
        throw new DumpError("Pengambilan untuk tanggal lain sedang berjalan.", 409, parseDumpStatus(data))
    }
    if (!res.ok || data === null) {
        const detail = typeof data?.error === "string" ? `: ${data.error}` : ""
        throw new DumpError(`Server menjawab ${res.status}${detail}`, res.status)
    }
    return parseDumpStatus(data)
}

export function getDump(kind: DumpKind, signal?: AbortSignal): Promise<DumpStatus> {
    return call(kind, "GET", undefined, signal)
}

// Starts dumping the dates (today when not given). Rejects with a 409
// DumpError, carrying the running run, while a run over other dates goes on.
export function startDump(
    kind: DumpKind,
    range?: { from: string; until: string },
    signal?: AbortSignal,
): Promise<DumpStatus> {
    const query = new URLSearchParams(range ? { from: range.from, until: range.until } : {})
    return call(kind, "POST", query, signal)
}

export function stopDump(kind: DumpKind, signal?: AbortSignal): Promise<DumpStatus> {
    return call(kind, "DELETE", undefined, signal)
}

// Polls the dump until no run goes on, and resolves with that status.
// onStatus gets every status seen while it runs. Rejects when deadline (ms
// since epoch) passes first.
export async function waitForDump(
    kind: DumpKind,
    signal?: AbortSignal,
    onStatus?: (status: DumpStatus) => void,
    deadline?: number,
): Promise<DumpStatus> {
    for (;;) {
        await sleep(POLL_INTERVAL_MS, signal)
        const status = await getDump(kind, signal)
        if (!status.running) return status
        onStatus?.(status)
        if (deadline !== undefined && Date.now() > deadline) {
            throw new DumpError("Pengambilan terlalu lama. Coba lagi nanti.", 0, status)
        }
    }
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
