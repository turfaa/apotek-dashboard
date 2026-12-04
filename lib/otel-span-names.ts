import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"

import { type Context, SpanKind } from "@opentelemetry/api"
import type { ReadableSpan, Span, SpanProcessor } from "@opentelemetry/sdk-trace"

import { findApiRule, findPageRule, splitPath } from "./access"

// Next.js names a request's span after its route ("GET /salary/[id]") only
// when the request reaches a page or route handler, and only in a second
// pass. Every request's root span is the first pass, which runs the proxy and
// ends before the second starts: it stays "GET". Requests that never reach a
// route (/api/* rewrites to the backends, redirects, static files, 404s) are
// only that span.
//
// This names such a span after its path, reduced to a bounded set of names:
// the collector makes span metrics per server span name, so raw paths (IDs,
// scanners' URLs) must not end up in it. The path itself stays in the span's
// http.target.
export class RequestSpanNameProcessor implements SpanProcessor {
    private readonly names: PathNames

    constructor(names: Partial<PathNames> = {}) {
        this.names = {
            appRoutes: names.appRoutes ?? readAppRoutes(),
            publicFiles: names.publicFiles ?? readPublicFiles(),
        }
    }

    onStart(_span: Span, _parentContext: Context): void {}

    onEnding(span: Span): void {
        if (span.kind !== SpanKind.SERVER || !/^(RSC )?[A-Z]+$/.test(span.name)) return

        const target = span.attributes["http.target"]
        if (typeof target === "string") {
            span.updateName(`${span.name} ${spanPathName(target, this.names)}`)
        }
    }

    onEnd(_span: ReadableSpan): void {}

    forceFlush(): Promise<void> {
        return Promise.resolve()
    }

    shutdown(): Promise<void> {
        return Promise.resolve()
    }
}

export interface PathNames {
    // The app's routes, as Next.js names them: "/salary/snapshots/[id]".
    appRoutes: readonly string[]
    // Files in public/, by name.
    publicFiles: ReadonlySet<string>
}

// A request path, reduced to a bounded set of names: the app route it
// matches, the API rule it falls under, a static file's directory, a public
// file, the page rule it falls under, or "/**" for anything else.
export function spanPathName(
    target: string,
    { appRoutes = [], publicFiles = new Set() }: Partial<PathNames> = {},
): string {
    let path = target.split(/[?#]/, 1)[0] || "/"
    if (!path.startsWith("/")) {
        try {
            path = new URL(path).pathname
        } catch {
            return "/**"
        }
    }
    if (path.length > 1 && path.endsWith("/")) path = path.slice(0, -1)

    if (path.startsWith("/_next/")) {
        const [, , dir] = path.split("/")
        return dir ? `/_next/${dir}/*` : "/_next/**"
    }

    const route = matchAppRoute(appRoutes, path)
    if (route) return route

    if (path === "/api" || path.startsWith("/api/")) {
        const rule = findApiRule(path)
        if (rule) return path === rule.source ? rule.source : `${rule.source}/*`
        return "/api/**"
    }

    if (publicFiles.has(path.slice(1))) return path

    return findPageRule(path)?.pattern ?? "/**"
}

// The most specific route matching path: "[x]" matches one segment,
// "[...x]" one or more, "[[...x]]" any number.
export function matchAppRoute(routes: readonly string[], path: string): string | undefined {
    const pathSegments = splitPath(path)
    let best: string | undefined
    let bestScore = -1

    for (const route of routes) {
        const segments = splitPath(route)
        let score = 0
        let matched = true
        for (let i = 0; i < segments.length; i++) {
            const segment = segments[i]
            if (segment.startsWith("[[...")) {
                matched = i === segments.length - 1
                break
            }
            if (segment.startsWith("[...")) {
                matched = i === segments.length - 1 && pathSegments.length > i
                break
            }
            if (i >= pathSegments.length) {
                matched = false
                break
            }
            if (segment.startsWith("[")) continue
            if (segment !== pathSegments[i]) {
                matched = false
                break
            }
            score += 1
        }
        const last = segments.at(-1) ?? ""
        if (matched && !last.startsWith("[...") && !last.startsWith("[[...")) {
            matched = segments.length === pathSegments.length
            score += 0.5
        }
        if (matched && score > bestScore) {
            best = route
            bestScore = score
        }
    }

    return best
}

function readAppRoutes(): string[] {
    try {
        const manifest = JSON.parse(
            readFileSync(join(process.cwd(), ".next", "app-path-routes-manifest.json"), "utf8"),
        ) as Record<string, string>
        return [...new Set(Object.values(manifest))].filter((route) => !route.startsWith("/_"))
    } catch {
        return []
    }
}

function readPublicFiles(): Set<string> {
    try {
        return new Set(
            readdirSync(join(process.cwd(), "public"), { withFileTypes: true })
                .filter((entry) => entry.isFile())
                .map((entry) => entry.name),
        )
    } catch {
        return new Set()
    }
}
