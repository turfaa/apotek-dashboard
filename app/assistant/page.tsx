import { Metadata } from "next"
import { Suspense } from "react"
import { EmptyState } from "@/components/empty-state"
import { PageHeader } from "@/components/page-header"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { Role } from "@/lib/api/auth"
import { getActivity, getApprovals, getConnections, getServerAddress } from "@/lib/api/assistant"
import Link from "next/link"
import { ActivityTable } from "./activity-table"
import { ApprovalsList } from "./approvals-list"
import { requireRole } from "@/lib/require-role"
import { Session } from "next-auth"
import { ConnectionsTable } from "./connections-table"
import { CopyAddress } from "./copy-address"

export const metadata: Metadata = {
    title: "Asisten AI",
    description: "Hubungkan Claude atau ChatGPT ke data apotek",
}

export default async function AssistantPage(): Promise<React.ReactElement> {
    const session = await requireRole([Role.ADMIN])

    return (
        <main className="mx-auto flex max-w-7xl flex-col gap-6 p-4 md:p-10">
            <PageHeader
                title="Asisten AI"
                description="Hubungkan Claude atau ChatGPT ke data apotek. Hanya admin yang dapat terhubung."
                print={false}
            />

            <Suspense fallback={<Skeleton className="h-40 w-full" />}>
                <ServerAddress session={session} />
            </Suspense>

            <Card>
                <CardHeader>
                    <CardTitle>Persetujuan</CardTitle>
                    <CardDescription>
                        Tindakan berisiko yang diminta asisten. Hanya admin yang meminta yang dapat
                        menyetujui, dalam 15 menit.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <Suspense fallback={<Skeleton className="h-24 w-full" />}>
                        <Approvals session={session} />
                    </Suspense>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>Asisten yang terhubung</CardTitle>
                    <CardDescription>
                        Putuskan koneksi yang tidak dipakai lagi. Panggilan berikutnya dari
                        asisten itu langsung ditolak.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <Suspense fallback={<Skeleton className="h-24 w-full" />}>
                        <Connections session={session} />
                    </Suspense>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>Aktivitas terakhir</CardTitle>
                    <CardDescription>
                        <Link href="/assistant/activity" className="underline underline-offset-4">
                            Lihat semua aktivitas
                        </Link>
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <Suspense fallback={<Skeleton className="h-24 w-full" />}>
                        <RecentActivity session={session} />
                    </Suspense>
                </CardContent>
            </Card>
        </main>
    )
}

async function ServerAddress({ session }: { session: Session | null }): Promise<React.ReactElement> {
    const result = await getServerAddress(session)

    return (
        <Card>
            <CardHeader>
                <CardTitle>Alamat server</CardTitle>
                <CardDescription>Tambahkan alamat ini sebagai konektor kustom.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
                {result.ok ? (
                    <CopyAddress address={result.data} />
                ) : (
                    <p className="text-sm text-destructive">
                        Layanan asisten sedang tidak tersedia. Coba lagi nanti.
                    </p>
                )}
                <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                    <li>
                        <strong>Claude</strong>: Settings → Connectors → Add custom connector, lalu
                        tempel alamat di atas.
                    </li>
                    <li>
                        <strong>Claude Code</strong>: jalankan{" "}
                        <code className="rounded bg-muted px-1">
                            claude mcp add --transport http apotek {result.ok ? result.data : "<alamat>"}
                        </code>
                        , lalu <code className="rounded bg-muted px-1">/mcp</code> untuk masuk.
                    </li>
                    <li>
                        <strong>ChatGPT</strong>: Settings → Apps → Create app (Developer mode),
                        tempel alamat di atas, dengan autentikasi OAuth.
                    </li>
                </ul>
            </CardContent>
        </Card>
    )
}

async function Connections({ session }: { session: Session | null }): Promise<React.ReactElement> {
    const result = await getConnections(session)
    if (!result.ok) {
        return (
            <EmptyState
                tone="error"
                title="Daftar koneksi tidak dapat dimuat"
                description="Layanan asisten sedang tidak tersedia. Coba lagi nanti."
            />
        )
    }
    if (result.data.length === 0) {
        return (
            <EmptyState
                title="Belum ada asisten yang terhubung"
                description="Tambahkan alamat server di atas ke Claude atau ChatGPT."
            />
        )
    }
    return <ConnectionsTable connections={result.data} />
}

async function Approvals({ session }: { session: Session | null }): Promise<React.ReactElement> {
    const result = await getApprovals(session)
    if (!result.ok) {
        return (
            <EmptyState
                tone="error"
                title="Persetujuan tidak dapat dimuat"
                description="Layanan asisten sedang tidak tersedia. Coba lagi nanti."
            />
        )
    }
    if (result.data.length === 0) {
        return (
            <EmptyState
                title="Tidak ada permintaan"
                description="Permintaan persetujuan dari asisten dalam 30 hari terakhir muncul di sini."
            />
        )
    }
    return <ApprovalsList approvals={result.data} />
}

async function RecentActivity({ session }: { session: Session | null }): Promise<React.ReactElement> {
    const [activity, connections] = await Promise.all([getActivity(session, 10), getConnections(session)])
    if (!activity.ok) {
        return (
            <EmptyState
                tone="error"
                title="Aktivitas tidak dapat dimuat"
                description="Layanan asisten sedang tidak tersedia. Coba lagi nanti."
            />
        )
    }
    if (activity.data.length === 0) {
        return <EmptyState title="Belum ada aktivitas" description="Panggilan asisten akan muncul di sini." />
    }
    return <ActivityTable activity={activity.data} connections={connections.ok ? connections.data : []} />
}
