import {
    apiTargetPath,
    findApiRule,
    isApiMethodAllowed,
    isPageAllowed,
    isReadMethod,
    type Backend,
} from "@/lib/access"
import { Role } from "@/lib/api/auth"
import { auth } from "@/lib/auth"
import { context, propagation } from "@opentelemetry/api"
import { NextAuthRequest } from "next-auth"
import { NextResponse } from "next/server"

const backendUrls: Record<Backend, string | undefined> = {
    vmedis: process.env.VMEDIS_PROXY_URL,
    hris: process.env.HRIS_PROXY_URL,
    mcp: process.env.MCP_INTERNAL_URL,
}

// Whether a write comes from a page of this dashboard. Writes to apotek-mcp
// connect assistants and end connections, so they must not be sent by
// another site's form (on top of the session cookie being SameSite=Lax).
function isSameOrigin(request: NextAuthRequest): boolean {
    const origin = request.headers.get("origin")
    const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host")
    if (!origin || !host) {
        return false
    }
    try {
        return new URL(origin).host === host
    } catch {
        return false
    }
}

// Files served from /public and app/icon.png live at the root, e.g.
// /favicon.ico, /manifest.json, /icon.png. No page sits at a root dynamic
// segment (checked by `npm run check:access`), so these can't be pages.
const ROOT_FILE = /^\/[^/]+\.[A-Za-z0-9]+$/

// The readiness probe (app/health/route.ts) is public: probes don't sign in.
const HEALTH_PATH = "/health"

function isFrameworkPath(pathname: string): boolean {
    return (
        pathname === HEALTH_PATH ||
        pathname.startsWith("/_next/") ||
        pathname === "/api/auth" ||
        pathname.startsWith("/api/auth/") ||
        ROOT_FILE.test(pathname)
    )
}

export default auth(async function middleware(
    request: NextAuthRequest,
): Promise<NextResponse> {
    const { pathname, search } = request.nextUrl
    const role = request.auth?.user?.role ?? Role.GUEST

    if (isFrameworkPath(pathname)) {
        return NextResponse.next()
    }

    if (pathname === "/api" || pathname.startsWith("/api/")) {
        const rule = findApiRule(pathname)
        if (!rule) {
            return NextResponse.json({ message: "Not Found" }, { status: 404 })
        }

        if (!isApiMethodAllowed(rule, request.method, role)) {
            return NextResponse.json(
                { message: "Unauthorized" },
                { status: 401 },
            )
        }

        if (
            rule.backend === "mcp" &&
            !isReadMethod(request.method) &&
            !isSameOrigin(request)
        ) {
            return NextResponse.json({ message: "Forbidden" }, { status: 403 })
        }

        const requestHeaders = new Headers(request.headers)
        // Only apotek-mcp gets the shared secret, and nobody can send their own.
        requestHeaders.delete("x-internal-secret")
        if (rule.backend === "mcp") {
            requestHeaders.set("x-internal-secret", process.env.MCP_INTERNAL_SECRET ?? "")
        }
        requestHeaders.set("x-email", request.auth?.user?.email ?? "")
        // The user's name, e.g. for the keterangan of Vmedis journal entries
        // HRIS posts. Percent-encoded: header values can't hold every name.
        requestHeaders.set("x-name", encodeURIComponent(request.auth?.user?.name ?? ""))

        // The rewrite is proxied by Next.js, not by an instrumented fetch:
        // pass the trace context on so the backend's spans join this trace.
        propagation.inject(context.active(), requestHeaders, {
            set: (headers, key, value) => headers.set(key, value),
        })

        const url = `${backendUrls[rule.backend]}${apiTargetPath(rule, pathname)}${search}`
        // `request.headers` replaces the headers sent upstream, so a client
        // can't pass its own X-Email or X-Name through to the backends.
        return NextResponse.rewrite(url, {
            request: { headers: requestHeaders },
        })
    }

    if (!isPageAllowed(pathname, role)) {
        const url = request.nextUrl.clone()
        url.pathname = "/"
        url.search = ""
        return NextResponse.redirect(url)
    }

    return NextResponse.next()
})

export const config = {
    // Skip static build output; everything else goes through the checks above.
    matcher: ["/((?!_next/static|_next/image).*)"],
}
