import { trace } from "@opentelemetry/api"
import { format } from "node:util"

type Level = "DEBUG" | "INFO" | "WARN" | "ERROR"

const methods: Record<"debug" | "log" | "info" | "warn" | "error", Level> = {
    debug: "DEBUG",
    log: "INFO",
    info: "INFO",
    warn: "WARN",
    error: "ERROR",
}

/**
 * Makes server-side console output one JSON line per call, carrying the
 * trace and span IDs of the active span, like the Go services' logs. A call
 * with one plain object, e.g. console.error({ msg: "...", digest }), logs its
 * fields as they are. For production only: dev keeps Next.js' readable output.
 */
export function installJSONConsole(): void {
    for (const [method, level] of Object.entries(methods)) {
        const stream = level === "ERROR" || level === "WARN" ? process.stderr : process.stdout

        console[method as keyof typeof methods] = (...args: unknown[]) => {
            const spanContext = trace.getActiveSpan()?.spanContext()
            const fields =
                args.length === 1 && isPlainObject(args[0])
                    ? args[0]
                    : { msg: stripAnsi(format(...args)), ...errorFields(args) }

            stream.write(
                JSON.stringify({
                    time: new Date().toISOString(),
                    level,
                    ...fields,
                    trace_id: spanContext?.traceId,
                    span_id: spanContext?.spanId,
                }) + "\n",
            )
        }
    }
}

// Terminal colors, e.g. from Next.js and Auth.js, are noise in log storage.
// eslint-disable-next-line no-control-regex
const ANSI = /\u001b\[[0-9;]*m/g

function stripAnsi(text: string): string {
    return text.replace(ANSI, "")
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
    return (
        typeof value === "object" &&
        value !== null &&
        Object.getPrototypeOf(value) === Object.prototype
    )
}

function errorFields(args: unknown[]): Record<string, string> {
    const err = args.find((arg) => arg instanceof Error)
    return err ? { error: err.message, stack: err.stack ?? "" } : {}
}
