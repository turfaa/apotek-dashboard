import assert from "node:assert/strict"
import { afterEach, beforeEach, test } from "node:test"

import { context, trace, TraceFlags } from "@opentelemetry/api"
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks"

import { installJSONConsole } from "./json-console"

const original = { ...console }
const originalWrite = { out: process.stdout.write, err: process.stderr.write }
let written: { stream: string; line: string }[] = []

beforeEach(() => {
    written = []
    process.stdout.write = ((line: string) => written.push({ stream: "out", line }) > 0) as typeof process.stdout.write
    process.stderr.write = ((line: string) => written.push({ stream: "err", line }) > 0) as typeof process.stderr.write
    installJSONConsole()
})

afterEach(() => {
    Object.assign(console, original)
    process.stdout.write = originalWrite.out
    process.stderr.write = originalWrite.err
})

test("logs one JSON line with the active span's trace ID", () => {
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable())
    const span = trace.wrapSpanContext({
        traceId: "0af7651916cd43dd8448eb211c80319c",
        spanId: "b7ad6b7169203331",
        traceFlags: TraceFlags.SAMPLED,
    })
    context.with(trace.setSpan(context.active(), span), () => {
        console.info("dumped %d shifts", 3)
    })

    assert.equal(written.length, 1)
    const record = JSON.parse(written[0].line)
    assert.equal(written[0].stream, "out")
    assert.equal(record.level, "INFO")
    assert.equal(record.msg, "dumped 3 shifts")
    assert.equal(record.trace_id, span.spanContext().traceId)
    assert.equal(record.span_id, span.spanContext().spanId)
})

test("logs an object's fields, errors to stderr, without colors", () => {
    console.error({ msg: "Request error", digest: "123" })
    console.warn("\u001b[33m[auth][warn]\u001b[0m careful")

    const [error, warn] = written.map((w) => ({ ...w, record: JSON.parse(w.line) }))
    assert.equal(error.stream, "err")
    assert.equal(error.record.level, "ERROR")
    assert.equal(error.record.digest, "123")
    assert.equal(warn.record.msg, "[auth][warn] careful")
})
