import assert from "node:assert/strict"
import { test } from "node:test"

import { context, SpanKind, trace } from "@opentelemetry/api"
import { InMemorySpanExporter, SimpleSpanProcessor, TracerProvider } from "@opentelemetry/sdk-trace"

import { matchAppRoute, RequestSpanNameProcessor, spanPathName } from "./otel-span-names"

const appRoutes = ["/", "/salary", "/salary/snapshots", "/salary/snapshots/[id]", "/employees/new", "/employees/[id]/edit", "/api/auth/[...nextauth]", "/docs/[[...slug]]"]
const publicFiles = new Set(["favicon.ico", "manifest.json"])

function setup() {
    const exporter = new InMemorySpanExporter()
    const tracer = new TracerProvider({
        spanProcessors: [
            new RequestSpanNameProcessor({ appRoutes, publicFiles }),
            new SimpleSpanProcessor({ exporter }),
        ],
    }).getTracer("test")
    return { exporter, tracer }
}

// Like Next.js: the proxy's pass is the root, named "GET" with the URL in
// http.target; a request that reaches a route has a second pass under it,
// renamed to its route before it ends.
function request(
    tracer: ReturnType<typeof setup>["tracer"],
    target: string,
    route?: string,
    method = "GET",
) {
    const root = tracer.startSpan(method, {
        kind: SpanKind.SERVER,
        attributes: { "http.method": method, "http.target": target },
    })
    const ctx = trace.setSpan(context.active(), root)
    tracer.startSpan(`middleware ${method}`, {}, ctx).end()
    if (route) {
        const pass = tracer.startSpan(method, { kind: SpanKind.SERVER }, ctx)
        pass.setAttribute("http.route", route)
        pass.updateName(`${method} ${route}`)
        pass.end()
    }
    root.end()
}

test("a request's root span is named by the route its path matches", () => {
    const { exporter, tracer } = setup()
    request(tracer, "/salary/snapshots/42?month=2026-11", "/salary/snapshots/[id]")

    assert.deepEqual(
        exporter.getFinishedSpans().map((s) => s.name),
        ["middleware GET", "GET /salary/snapshots/[id]", "GET /salary/snapshots/[id]"],
    )
})

test("requests that reach no route are named by a bounded form of their path", () => {
    const { exporter, tracer } = setup()
    request(tracer, "/api/drugs?q=amox")
    request(tracer, "/api/employees/7/salary", undefined, "PUT")
    request(tracer, "/favicon.ico")
    request(tracer, "/wp-login.php")

    assert.deepEqual(
        exporter
            .getFinishedSpans()
            .filter((s) => s.kind === SpanKind.SERVER)
            .map((s) => s.name),
        ["GET /api/drugs", "PUT /api/employees/*", "GET /favicon.ico", "GET /**"],
    )
})

test("spans that already have a route, and other spans, are left alone", () => {
    const { exporter, tracer } = setup()
    tracer.startSpan("GET", { kind: SpanKind.CLIENT, attributes: { "http.target": "/x" } }).end()
    tracer.startSpan("RSC GET /shifts", { kind: SpanKind.SERVER }).end()

    assert.deepEqual(
        exporter.getFinishedSpans().map((s) => s.name),
        ["GET", "RSC GET /shifts"],
    )
})

test("spanPathName", () => {
    const cases: [string, string][] = [
        ["/", "/"],
        ["/salary", "/salary"],
        ["/salary/", "/salary"],
        ["/salary/snapshots/7", "/salary/snapshots/[id]"],
        ["/salary/nope", "/salary/**"],
        ["/employees/new", "/employees/new"],
        ["/employees/3/edit", "/employees/[id]/edit"],
        ["/shifts?print=true", "/shifts"],
        ["/api/attendances/types/3", "/api/attendances/types/*"],
        ["/api/attendances", "/api/attendances"],
        ["/api/auth/session", "/api/auth/[...nextauth]"],
        ["/api/unknown/1", "/api/**"],
        ["/_next/static/chunks/abc.js", "/_next/static/*"],
        ["/_next/image?url=x", "/_next/image/*"],
        ["/favicon.ico", "/favicon.ico"],
        ["/does/not/exist", "/**"],
        ["http://example.com/shifts", "/shifts"],
    ]
    for (const [target, want] of cases) {
        assert.equal(spanPathName(target, { appRoutes, publicFiles }), want, target)
    }
})

test("matchAppRoute", () => {
    assert.equal(matchAppRoute(appRoutes, "/docs"), "/docs/[[...slug]]")
    assert.equal(matchAppRoute(appRoutes, "/docs/a/b"), "/docs/[[...slug]]")
    assert.equal(matchAppRoute(appRoutes, "/api/auth"), undefined)
    assert.equal(matchAppRoute(appRoutes, "/employees/new/edit"), "/employees/[id]/edit")
    assert.equal(matchAppRoute(appRoutes, "/salary/snapshots/1/2"), undefined)
})
