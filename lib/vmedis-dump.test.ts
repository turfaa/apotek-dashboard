import { test } from "node:test"
import assert from "node:assert/strict"
import { DumpStatus, formatDumpRange, parseDumpStatus, runOutcome, runsOver } from "./vmedis-dump"

const running = (from: string, until: string, startedAt: string): DumpStatus => ({
    running: true,
    from,
    until,
    startedAt,
    stopRequested: false,
    lastSyncedAt: null,
    lastRun: null,
})

const finished = (lastRun: DumpStatus["lastRun"]): DumpStatus => ({
    running: false,
    from: null,
    until: null,
    startedAt: null,
    stopRequested: false,
    lastSyncedAt: null,
    lastRun,
})

test("a watched run ends with the outcome recorded for it", () => {
    const started = running("2026-11-01", "2026-11-30", "2026-12-18T10:00:00+07:00")
    const result = {
        from: "2026-11-01",
        until: "2026-11-30",
        startedAt: "2026-12-18T03:00:00Z",
        finishedAt: "2026-12-18T03:02:00Z",
        outcome: "stopped" as const,
    }
    assert.deepEqual(runOutcome(started, finished(result)), result)
})

test("another run's outcome isn't the watched run's", () => {
    const started = running("2026-11-01", "2026-11-30", "2026-12-18T10:00:00+07:00")
    const earlier = {
        from: "2026-11-01",
        until: "2026-11-30",
        startedAt: "2026-12-18T09:00:00+07:00",
        finishedAt: "2026-12-18T09:02:00+07:00",
        outcome: "succeeded" as const,
    }
    assert.equal(runOutcome(started, finished(earlier)), null)
    assert.equal(runOutcome(started, finished(null)), null)
})

test("a run covers the page's dates when they're inside its own", () => {
    const status = running("2026-11-01", "2026-11-30", "2026-12-18T10:00:00+07:00")
    assert.equal(runsOver(status, "2026-11-05", "2026-11-06"), true)
    assert.equal(runsOver(status, "2026-11-01", "2026-11-30"), true)
    assert.equal(runsOver(status, "2026-11-25", "2026-12-01"), false)
    assert.equal(runsOver(finished(null), "2026-11-05", "2026-11-06"), false)
})

test("the status is read from the proxy's answer", () => {
    const status = parseDumpStatus({ running: true, from: "2026-11-01", until: "2026-11-02", startedAt: "x", stopRequested: true })
    assert.equal(status.running, true)
    assert.equal(status.stopRequested, true)
    assert.equal(status.lastRun, null)
    assert.equal(status.lastSyncedAt, null)
})

test("dates are shown in Indonesian", () => {
    assert.equal(formatDumpRange("2026-12-18", "2026-12-18"), "18 Des 2026")
    assert.equal(formatDumpRange("2026-11-01", "2026-11-30"), "1 Nov 2026 – 30 Nov 2026")
})
