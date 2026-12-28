import Link from "next/link"
import { Badge } from "@/components/ui/badge"
import { approvalStatusLabels, toolLabel, type Approval } from "@/lib/api/assistant"

const dateTime = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" })

// Approvals, pending first. Each opens its approval page.
export function ApprovalsList({ approvals }: { approvals: Approval[] }): React.ReactElement {
    const sorted = [...approvals].sort(
        (a, b) =>
            Number(b.status === "pending") - Number(a.status === "pending") ||
            b.createdAt.localeCompare(a.createdAt),
    )
    return (
        <ul className="divide-y rounded-md border">
            {sorted.map((a) => (
                <li key={a.id}>
                    <Link
                        href={`/assistant/approvals/${encodeURIComponent(a.id)}`}
                        className="flex min-h-11 flex-wrap items-center justify-between gap-2 p-3 hover:bg-muted/50"
                    >
                        <span className="flex flex-col">
                            <span className="font-medium">{toolLabel(a.tool)}</span>
                            <span className="text-xs text-muted-foreground">
                                {a.clientName || "Asisten"} · {a.adminName || a.adminEmail} ·{" "}
                                {dateTime.format(new Date(a.createdAt))}
                            </span>
                        </span>
                        <Badge variant={a.status === "pending" ? "default" : a.status === "unknown" ? "destructive" : "secondary"}>
                            {approvalStatusLabels[a.status] ?? a.status}
                        </Badge>
                    </Link>
                </li>
            ))}
        </ul>
    )
}
