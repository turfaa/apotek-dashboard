// The state of the on-demand sales sync, as vmedis-proxy-api reports it.
export interface SalesSyncStatus {
    running: boolean
    // RFC 3339; when the running sync started. Null when none runs.
    startedAt: string | null
    // RFC 3339; when the sales dump (scheduled or on demand) last succeeded.
    lastSyncedAt: string | null
}

// When a sync is over, the time the sales were dumped if it succeeded, or
// null if it failed. `started` is the answer to starting it, `final` the
// first status that isn't running. A sync that started nothing (the sales
// were dumped moments ago) succeeds with that dump; one that ran succeeds if
// a dump finished at or after its start, by it or by the scheduled one.
export function syncFinished(started: SalesSyncStatus, final: SalesSyncStatus): string | null {
    if (final.lastSyncedAt === null) return null
    if (!started.running || started.startedAt === null) return final.lastSyncedAt
    return Date.parse(final.lastSyncedAt) >= Date.parse(started.startedAt) ? final.lastSyncedAt : null
}
