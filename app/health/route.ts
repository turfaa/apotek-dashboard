// Kubernetes readiness probe: 200 while the server is serving. Public (see
// proxy.ts), checks no backend, and is not traced (see lib/otel-sampler.ts).
export function GET(): Response {
    return Response.json({ status: "ok" })
}
