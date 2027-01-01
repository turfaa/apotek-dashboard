import { Metadata } from "next"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card"
import { Role } from "@/lib/api/auth"
import {
    approvalStatusLabels,
    checkPlace,
    getApproval,
    isApprovalId,
    safeOutcomeLink,
    toolLabel,
} from "@/lib/api/assistant"
import { auth } from "@/lib/auth"
import { SignInButton, SignOutButton } from "../../connect/session-buttons"
import { ApprovalDetailsView } from "./approval-details"
import { DecideForm } from "./decide-form"

export const metadata: Metadata = {
    title: "Persetujuan Asisten AI",
    robots: { index: false, follow: false },
    referrer: "no-referrer",
}

type Params = Promise<{ id: string }>

const dateTime = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" })

// An assistant sends the admin here to approve an action it asked for.
// Open to every role (lib/access.ts) so a signed-out admin can sign in and
// come back; apotek-mcp checks the live role and that this admin asked.
// Everything shown comes from apotek-mcp, which fetched it itself.
export default async function ApprovalPage({ params }: { params: Params }): Promise<React.ReactElement> {
    const { id } = await params
    const session = await auth()
    const here = `/assistant/approvals/${encodeURIComponent(id)}`

    if (!isApprovalId(id)) {
        return <Message title="Tautan tidak valid">Tautan ini tidak berisi permintaan persetujuan.</Message>
    }
    if (!session?.user?.email) {
        return (
            <Message title="Masuk untuk memeriksa permintaan asisten" action={<SignInButton redirectTo={here} />}>
                Asisten AI meminta persetujuan Anda. Masuk dengan akun Google Anda; Anda akan kembali ke
                halaman ini.
            </Message>
        )
    }
    const notAdmin = (
        <Message title="Hanya admin yang dapat menyetujui" action={<SignOutButton redirectTo={here} />}>
            Anda masuk sebagai <strong>{session.user.email}</strong>, yang bukan admin.
        </Message>
    )
    if (session.user.role !== Role.ADMIN) {
        return notAdmin
    }

    const result = await getApproval(id, session)
    if (!result.ok) {
        switch (result.error) {
            case "not_admin":
                return notAdmin
            case "expired":
            case "invalid_request":
                return <Message title="Permintaan tidak ditemukan">Mungkin sudah lebih dari satu tahun, atau tautannya salah.</Message>
            default:
                return <Message title="Layanan asisten sedang tidak tersedia">Coba lagi dalam beberapa saat.</Message>
        }
    }
    const a = result.data
    const mine = a.adminEmail === session.user.email

    return (
        <main className="mx-auto flex max-w-2xl flex-col gap-4 p-4 md:p-10">
            <Card>
                <CardHeader className="gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                        <h1 className="text-lg font-semibold leading-tight">
                            {a.details?.title ?? toolLabel(a.tool)}
                        </h1>
                        <Badge variant={a.status === "pending" ? "default" : "secondary"}>
                            {approvalStatusLabels[a.status] ?? a.status}
                        </Badge>
                    </div>
                    <CardDescription>
                        Diminta oleh <strong>{a.clientName || "asisten"}</strong> atas nama{" "}
                        {a.adminName || a.adminEmail}, {dateTime.format(new Date(a.createdAt))}.
                        {a.status === "pending" && <> Berlaku sampai {dateTime.format(new Date(a.expiresAt))}.</>}
                    </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col gap-4">
                    {a.status === "pending" && !mine && (
                        <Notice tone="warning">
                            Permintaan ini dibuat oleh asisten milik {a.adminName || a.adminEmail}. Hanya admin itu
                            yang dapat menyetujui atau menolaknya.
                        </Notice>
                    )}
                    {a.changed && (
                        <Notice tone="error">
                            Datanya berubah sejak asisten meminta ini, jadi tidak dapat disetujui. Minta asisten
                            membuat permintaan baru.
                        </Notice>
                    )}
                    {a.detailsError && <Notice tone="error">Rincian tidak dapat dimuat: {a.detailsError}</Notice>}
                    {a.details && <ApprovalDetailsView details={a.details} />}
                    {a.status !== "pending" && (
                        <Finished outcome={a.outcome} status={a.status} tool={a.tool} link={a.outcomeLink} />
                    )}
                    {/* Always rendered, so a file saved on approval stays offered after the refresh. */}
                    <DecideForm
                        id={a.id}
                        pending={a.status === "pending"}
                        canDecide={a.canDecide}
                        approveLabel={a.details?.approveLabel ?? "Setujui"}
                    />
                </CardContent>
            </Card>
        </main>
    )
}

function Finished({
    status,
    outcome,
    tool,
    link,
}: {
    status: string
    outcome?: string
    tool: string
    link?: string
}): React.ReactElement {
    const place = checkPlace(tool)
    const href = safeOutcomeLink(link)
    const text: Record<string, string> = {
        succeeded: "Sudah dijalankan.",
        rejected: "Ditolak. Tidak ada yang diubah.",
        expired: "Kedaluwarsa. Tidak ada yang diubah.",
        failed: "Gagal. Tidak ada yang diubah.",
        unknown: `Hasilnya tidak pasti: periksa di ${place} sebelum mencoba lagi.`,
        approved: "Sedang dijalankan.",
    }
    return (
        <Notice tone={status === "succeeded" ? "info" : status === "unknown" || status === "failed" ? "error" : "info"}>
            {text[status] ?? status}
            {outcome && <span className="block text-muted-foreground">{outcome}</span>}
            {href && (
                <a href={href} target="_blank" rel="noopener noreferrer" className="mt-1 block font-medium underline">
                    Periksa di {place === "Vmedis" ? "Vmedis" : "halaman terkait"}
                </a>
            )}
        </Notice>
    )
}

function Notice({
    tone,
    children,
}: {
    tone: "info" | "warning" | "error"
    children: React.ReactNode
}): React.ReactElement {
    const styles = {
        info: "border-border bg-muted/50",
        warning: "border-amber-500/50 bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-100",
        error: "border-destructive/50 bg-destructive/10 text-destructive",
    }
    return (
        <div role={tone === "info" ? "status" : "alert"} className={`rounded-md border p-3 text-sm ${styles[tone]}`}>
            {children}
        </div>
    )
}

function Message({
    title,
    action,
    children,
}: {
    title: string
    action?: React.ReactNode
    children: React.ReactNode
}): React.ReactElement {
    return (
        <main className="mx-auto max-w-xl p-4 md:p-10">
            <Card>
                <CardHeader>
                    <h1 className="text-lg font-semibold leading-tight">{title}</h1>
                    <CardDescription>{children}</CardDescription>
                </CardHeader>
                {action && <CardContent>{action}</CardContent>}
            </Card>
        </main>
    )
}
