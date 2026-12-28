import { Metadata } from "next"
import { EmptyState } from "@/components/empty-state"
import { PageHeader } from "@/components/page-header"
import { Card, CardContent } from "@/components/ui/card"
import { Role } from "@/lib/api/auth"
import { getActivity, getConnections } from "@/lib/api/assistant"
import { requireRole } from "@/lib/require-role"
import { ActivityTable } from "../activity-table"

export const metadata: Metadata = {
    title: "Aktivitas Asisten AI",
    description: "Semua panggilan asisten AI dan keputusan persetujuan",
}

export default async function AssistantActivityPage(): Promise<React.ReactElement> {
    const session = await requireRole([Role.ADMIN])
    const [activity, connections] = await Promise.all([getActivity(session, 500), getConnections(session)])

    return (
        <main className="mx-auto flex max-w-7xl flex-col gap-6 p-4 md:p-10">
            <PageHeader
                title="Aktivitas Asisten AI"
                description="500 panggilan terakhir. Bacaan disimpan 90 hari, perubahan dan persetujuan 1 tahun."
                print={false}
            />
            <Card>
                <CardContent className="pt-6">
                    {!activity.ok ? (
                        <EmptyState tone="error" title="Aktivitas tidak dapat dimuat" description="Layanan asisten sedang tidak tersedia. Coba lagi nanti." />
                    ) : activity.data.length === 0 ? (
                        <EmptyState title="Belum ada aktivitas" description="Panggilan asisten akan muncul di sini." />
                    ) : (
                        <ActivityTable activity={activity.data} connections={connections.ok ? connections.data : []} />
                    )}
                </CardContent>
            </Card>
        </main>
    )
}
