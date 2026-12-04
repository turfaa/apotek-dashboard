import { OTLPMetricExporter } from "@opentelemetry/exporter-metrics-otlp-http"
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http"
import { RuntimeNodeInstrumentation } from "@opentelemetry/instrumentation-runtime-node"
import { UndiciInstrumentation } from "@opentelemetry/instrumentation-undici"
import { resourceFromAttributes } from "@opentelemetry/resources"
import { PeriodicExportingMetricReader } from "@opentelemetry/sdk-metrics"
import { NodeSDK } from "@opentelemetry/sdk-node"
import { ATTR_SERVICE_NAME } from "@opentelemetry/semantic-conventions"

import { installJSONConsole } from "./lib/json-console"

// Traces and metrics go to the OpenTelemetry Collector over OTLP/HTTP,
// configured by the standard OTEL_* variables (OTEL_EXPORTER_OTLP_ENDPOINT,
// OTEL_RESOURCE_ATTRIBUTES, ...). Without an endpoint, e.g. in local dev,
// nothing is set up.
//
// Next.js traces its own work (requests, rendering, route handlers, fetch).
// The undici instrumentation adds client spans to server-side fetches and
// sends the trace context to the VMEDIS and HRIS backends, so their spans
// join the dashboard's trace.
function exportEnabled(): boolean {
    return (
        process.env.OTEL_SDK_DISABLED !== "true" &&
        Boolean(
            process.env.OTEL_EXPORTER_OTLP_ENDPOINT ||
                process.env.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT,
        )
    )
}

// Logs are JSON lines with the trace ID, collected from stdout/stderr.
if (process.env.NODE_ENV === "production" && process.env.LOG_FORMAT !== "text") {
    installJSONConsole()
}

if (exportEnabled()) {
    const sdk = new NodeSDK({
        // OTEL_SERVICE_NAME and OTEL_RESOURCE_ATTRIBUTES are merged over it.
        resource: resourceFromAttributes({
            [ATTR_SERVICE_NAME]: "apotek-dashboard",
        }),
        traceExporter: new OTLPTraceExporter(),
        metricReaders: [
            new PeriodicExportingMetricReader({
                exporter: new OTLPMetricExporter(),
                exportIntervalMillis:
                    Number(process.env.OTEL_METRIC_EXPORT_INTERVAL) || 60_000,
            }),
        ],
        instrumentations: [
            new UndiciInstrumentation({
                // Only fetches made while serving a request: skips background
                // noise such as Next.js' own update checks.
                requireParentforSpans: true,
            }),
            new RuntimeNodeInstrumentation(),
        ],
    })

    sdk.start()

    process.once("SIGTERM", () => {
        sdk.shutdown().catch((err) =>
            console.error("Flushing OpenTelemetry:", err),
        )
    })
}
