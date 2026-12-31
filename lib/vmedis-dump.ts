import { format, parseISO } from "date-fns"
import { id as idLocale } from "date-fns/locale"

// The on-demand dumps of vmedis-proxy-api (/v1/sales/dump,
// /v1/sales/returns/dump and /v1/procurements/dump): the proxy dumps the given dates from Vmedis in the
// background, one run per dump at a time, and can be asked to stop.

export type DumpKind = "sales" | "sale-returns" | "procurements"

// The dashboard's API path of each dump (see lib/access.ts).
export const dumpPaths: Record<DumpKind, string> = {
    sales: "/api/sales/dump",
    "sale-returns": "/api/sales/returns/dump",
    procurements: "/api/procurements/dump",
}

export type DumpOutcome = "succeeded" | "failed" | "stopped"

export interface DumpRunResult {
    from: string
    until: string
    // RFC 3339.
    startedAt: string
    finishedAt: string
    outcome: DumpOutcome
    // Why a failed run failed.
    error?: string
}

export interface DumpStatus {
    running: boolean
    // The dates (YYYY-MM-DD) and start (RFC 3339) of the running run. Null
    // when none runs.
    from: string | null
    until: string | null
    startedAt: string | null
    // The running run was asked to stop and hasn't yet.
    stopRequested: boolean
    // RFC 3339; when the dump (scheduled or on demand) last succeeded over
    // dates up to today.
    lastSyncedAt: string | null
    // The last finished on-demand run.
    lastRun: DumpRunResult | null
}

export function parseDumpStatus(data: Record<string, unknown>): DumpStatus {
    return {
        running: Boolean(data.running),
        from: str(data.from),
        until: str(data.until),
        startedAt: str(data.startedAt),
        stopRequested: Boolean(data.stopRequested),
        lastSyncedAt: str(data.lastSyncedAt),
        lastRun: parseRunResult(data.lastRun),
    }
}

function parseRunResult(data: unknown): DumpRunResult | null {
    if (data === null || typeof data !== "object") return null
    const r = data as Record<string, unknown>
    return {
        from: String(r.from),
        until: String(r.until),
        startedAt: String(r.startedAt),
        finishedAt: String(r.finishedAt),
        outcome: r.outcome as DumpOutcome,
        error: str(r.error) ?? undefined,
    }
}

function str(v: unknown): string | null {
    return typeof v === "string" ? v : null
}

// How the run watched from `started` (a status that was running) ended,
// given `final`, the first status after it that isn't running: the outcome
// the proxy recorded for it, or null when it recorded none (the run was lost).
export function runOutcome(started: DumpStatus, final: DumpStatus): DumpRunResult | null {
    const last = final.lastRun
    if (last === null || started.startedAt === null) return null
    const sameRun =
        Date.parse(last.startedAt) === Date.parse(started.startedAt) &&
        last.from === started.from &&
        last.until === started.until
    return sameRun ? last : null
}

// Whether the running run is over the given dates.
export function runsOver(status: DumpStatus, from: string, until: string): boolean {
    return status.running && status.from !== null && status.until !== null && status.from <= from && until <= status.until
}

// "18 Des 2026", or "1 Nov 2026 – 30 Nov 2026" for a range.
export function formatDumpRange(from: string | null, until: string | null): string {
    if (from === null) return "hari ini"
    const day = (d: string) => format(parseISO(d), "d MMM yyyy", { locale: idLocale })
    return until === null || until === from ? day(from) : `${day(from)} – ${day(until)}`
}
