import { test } from "node:test"
import assert from "node:assert/strict"
import { syncFinished } from "./sales-sync"

const status = (running: boolean, startedAt: string | null, lastSyncedAt: string | null) => ({
    running,
    startedAt,
    lastSyncedAt,
})

test("a sync that ran succeeds when a dump finished after it started", () => {
    const started = status(true, "2026-12-18T10:00:00+07:00", "2026-12-18T09:45:00+07:00")
    assert.equal(
        syncFinished(started, status(false, null, "2026-12-18T10:00:40+07:00")),
        "2026-12-18T10:00:40+07:00",
    )
})

test("a sync that ran fails when the last dump is still the old one", () => {
    const started = status(true, "2026-12-18T10:00:00+07:00", "2026-12-18T09:45:00+07:00")
    assert.equal(syncFinished(started, status(false, null, "2026-12-18T09:45:00+07:00")), null)
    assert.equal(syncFinished(started, status(false, null, null)), null)
})

test("a sync that started nothing succeeds with the recent dump", () => {
    const started = status(false, null, "2026-12-18T09:59:30+07:00")
    assert.equal(syncFinished(started, started), "2026-12-18T09:59:30+07:00")
})

test("times in other offsets compare by instant", () => {
    const started = status(true, "2026-12-18T10:00:00+07:00", null)
    assert.equal(syncFinished(started, status(false, null, "2026-12-18T03:00:05Z")), "2026-12-18T03:00:05Z")
})
