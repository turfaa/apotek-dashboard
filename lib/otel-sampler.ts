import { type Context, SpanKind } from "@opentelemetry/api"
import {
    ParentBasedSampler,
    type Sampler,
    SamplingDecision,
    type SamplingResult,
} from "@opentelemetry/sdk-trace"

// Starts a trace only with a request (a server span), and keeps every span
// under one. Next.js also traces work outside any request, such as loading
// route modules at startup; each of those would be a one-span trace of its
// own, detached from everything.
class RequestRootSampler implements Sampler {
    shouldSample(_context: Context, _traceId: string, _name: string, kind: SpanKind): SamplingResult {
        return {
            decision:
                kind === SpanKind.SERVER
                    ? SamplingDecision.RECORD_AND_SAMPLED
                    : SamplingDecision.NOT_RECORD,
        }
    }

    toString(): string {
        return "RequestRootSampler"
    }
}

export function requestTracesSampler(): Sampler {
    return new ParentBasedSampler({ root: new RequestRootSampler() })
}
