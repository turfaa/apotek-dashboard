import { context, metrics, propagation, trace } from "@opentelemetry/api"
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks"
import {
    CompositePropagator,
    W3CBaggagePropagator,
    W3CTraceContextPropagator,
} from "@opentelemetry/core"
import { OTLPMetricExporter } from "@opentelemetry/exporter-metrics-otlp-http"
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http"
import { registerInstrumentations } from "@opentelemetry/instrumentation"
import { RuntimeNodeInstrumentation } from "@opentelemetry/instrumentation-runtime-node"
import { UndiciInstrumentation } from "@opentelemetry/instrumentation-undici"
import {
    defaultResource,
    detectResources,
    resourceAttributesEnvDetector,
    resourceFromAttributes,
} from "@opentelemetry/resources"
import { MeterProvider, PeriodicExportingMetricReader } from "@opentelemetry/sdk-metrics"
import { BatchSpanProcessor, TracerProvider } from "@opentelemetry/sdk-trace"
import { ATTR_SERVICE_NAME } from "@opentelemetry/semantic-conventions"

import { installJSONConsole } from "./lib/json-console"
import { requestTracesSampler } from "./lib/otel-sampler"
import { RequestSpanNameProcessor } from "./lib/otel-span-names"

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

// Set up from the SDK's parts rather than with NodeSDK, which loads every
// exporter it supports (gRPC, Zipkin, Prometheus, logs): about 10 MB more
// memory for nothing this app uses.
if (exportEnabled()) {
    // OTEL_SERVICE_NAME and OTEL_RESOURCE_ATTRIBUTES win over the default name.
    const resource = defaultResource()
        .merge(resourceFromAttributes({ [ATTR_SERVICE_NAME]: "apotek-dashboard" }))
        .merge(detectResources({ detectors: [resourceAttributesEnvDetector] }))

    const tracerProvider = new TracerProvider({
        resource,
        sampler: requestTracesSampler(),
        spanProcessors: [
            // Names request spans Next.js leaves as just "GET"; before the
            // exporter, which gets the span once it has ended.
            new RequestSpanNameProcessor(),
            new BatchSpanProcessor({ exporter: new OTLPTraceExporter() }),
        ],
    })
    const meterProvider = new MeterProvider({
        resource,
        readers: [
            new PeriodicExportingMetricReader({
                exporter: new OTLPMetricExporter(),
                exportIntervalMillis:
                    Number(process.env.OTEL_METRIC_EXPORT_INTERVAL) || 60_000,
            }),
        ],
    })

    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable())
    propagation.setGlobalPropagator(
        new CompositePropagator({
            propagators: [new W3CTraceContextPropagator(), new W3CBaggagePropagator()],
        }),
    )
    trace.setGlobalTracerProvider(tracerProvider)
    metrics.setGlobalMeterProvider(meterProvider)

    registerInstrumentations({
        instrumentations: [
            new UndiciInstrumentation({
                // Only fetches made while serving a request: skips background
                // noise such as Next.js' own update checks.
                requireParentforSpans: true,
            }),
            // Event loop delay is sampled every 100ms, not the default 10ms,
            // whose timer alone costs ~0.4% of a CPU core while idle.
            new RuntimeNodeInstrumentation({ monitoringPrecision: 100 }),
        ],
    })

    process.once("SIGTERM", () => {
        Promise.all([tracerProvider.shutdown(), meterProvider.shutdown()]).catch(
            (err) => console.error("Flushing OpenTelemetry:", err),
        )
    })
}
