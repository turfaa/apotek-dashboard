import assert from "node:assert/strict"
import { test } from "node:test"

import { context, SpanKind, trace } from "@opentelemetry/api"
import { InMemorySpanExporter, SimpleSpanProcessor, TracerProvider } from "@opentelemetry/sdk-trace"

import { requestTracesSampler } from "./otel-sampler"

test("only requests start traces; spans under a request are kept", () => {
    const exporter = new InMemorySpanExporter()
    const tracer = new TracerProvider({
        sampler: requestTracesSampler(),
        spanProcessors: [new SimpleSpanProcessor({ exporter })],
    }).getTracer("test")

    tracer.startSpan("load route module").end()

    const request = tracer.startSpan("GET /shifts", { kind: SpanKind.SERVER })
    const ctx = trace.setSpan(context.active(), request)
    tracer.startSpan("render route (app) /shifts", {}, ctx).end()
    tracer.startSpan("fetch GET /v2/shifts", { kind: SpanKind.CLIENT }, ctx).end()
    request.end()

    assert.deepEqual(
        exporter.getFinishedSpans().map((s) => s.name).sort(),
        ["GET /shifts", "fetch GET /v2/shifts", "render route (app) /shifts"],
    )
})

test("readiness probe requests are not traced", () => {
    const exporter = new InMemorySpanExporter()
    const tracer = new TracerProvider({
        sampler: requestTracesSampler(),
        spanProcessors: [new SimpleSpanProcessor({ exporter })],
    }).getTracer("test")

    for (const target of ["/health", "/health?probe=1", "/healthy"]) {
        const request = tracer.startSpan("GET", {
            kind: SpanKind.SERVER,
            attributes: { "http.method": "GET", "http.target": target },
        })
        const ctx = trace.setSpan(context.active(), request)
        tracer.startSpan(`handler ${target}`, {}, ctx).end()
        request.end()
    }

    assert.deepEqual(
        exporter.getFinishedSpans().map((s) => s.attributes["http.target"] ?? s.name).sort(),
        ["/healthy", "handler /healthy"],
    )
})
