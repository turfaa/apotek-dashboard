import type { Instrumentation } from "next"

// OpenTelemetry for the Node.js runtime; see instrumentation.node.ts.
export async function register() {
    if (process.env.NEXT_RUNTIME === "nodejs") {
        await import("./instrumentation.node")
    }
}

// Logs every uncaught server error with the trace it belongs to, so it can
// be found in Grafana from either side.
export const onRequestError: Instrumentation.onRequestError = async (
    error,
    request,
    context,
) => {
    const err = error as Error & { digest?: string }

    // One object: logged as JSON fields, with the trace ID, by the console
    // installJSONConsole sets up in production.
    console.error({
        msg: "Request error",
        "http.method": request.method,
        "url.path": request.path.split("?")[0],
        "http.route": context.routePath,
        "next.router_kind": context.routerKind,
        "next.route_type": context.routeType,
        "next.render_source": context.renderSource,
        digest: err.digest,
        error: err.message,
        stack: err.stack,
    })
}
