import { AlertTriangle, MessageSquareQuote } from "lucide-react"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { ApprovalDetails } from "@/lib/api/assistant"

// The details apotek-mcp fetched for this action. Flagged values (e.g. a bank
// account changed in the last 30 days) are marked; text the assistant wrote
// is labelled as such.
export function ApprovalDetailsView({ details }: { details: ApprovalDetails }): React.ReactElement {
    return (
        <div className="flex flex-col gap-4">
            {details.warnings?.map((w) => (
                <div key={w} role="alert" className="flex gap-2 rounded-md border border-amber-500/50 bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                    <span>{w}</span>
                </div>
            ))}

            <dl className="grid grid-cols-1 gap-x-4 gap-y-2 text-sm sm:grid-cols-[minmax(8rem,auto)_1fr]">
                {details.fields.map((f) => (
                    <div key={f.label} className="contents">
                        <dt className="text-muted-foreground">{f.label}</dt>
                        <dd className={`break-words ${f.flag ? "font-semibold text-amber-700 dark:text-amber-300" : ""}`}>
                            {f.fromAssistant ? (
                                <span className="inline-flex items-start gap-1 italic">
                                    <MessageSquareQuote className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                                    <span>
                                        “{f.value}” <span className="not-italic text-muted-foreground">(ditulis asisten)</span>
                                    </span>
                                </span>
                            ) : (
                                f.value
                            )}
                            {f.flag && <span className="sr-only"> (perlu diperiksa)</span>}
                        </dd>
                    </div>
                ))}
            </dl>

            {details.tables?.map((t) => (
                <div key={t.title} className="flex flex-col gap-2">
                    <h2 className="text-sm font-semibold">{t.title}</h2>
                    <div className="overflow-x-auto rounded-md border">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    {t.headers.map((h) => (
                                        <TableHead key={h}>{h}</TableHead>
                                    ))}
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {t.rows.map((r, i) => (
                                    <TableRow key={i} className={r.flag ? "bg-amber-50 dark:bg-amber-950" : undefined}>
                                        {r.cells.map((c, j) => (
                                            <TableCell key={j} className="whitespace-nowrap">
                                                {j === 0 && r.flag && (
                                                    <AlertTriangle className="mr-1 inline h-4 w-4 text-amber-600" aria-label="Perlu diperiksa" />
                                                )}
                                                {c}
                                            </TableCell>
                                        ))}
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                </div>
            ))}
        </div>
    )
}
