import { Role } from "@/lib/api/auth"
import { requireRole } from "@/lib/require-role"
import { getEmployees } from "@/lib/api/employee"
import { SnapshotsPageClient } from "./snapshots-page-client"
import { Metadata } from "next"
import { PageHeader } from "@/components/page-header"

export const metadata: Metadata = {
    title: "Snapshot Gaji",
    description: "Lihat dan kelola snapshot gaji karyawan.",
}

interface SnapshotsPageProps {
    searchParams: Promise<{
        employeeID?: string
        month?: string
    }>
}

export default async function SnapshotsPage({
    searchParams,
}: SnapshotsPageProps): Promise<React.ReactElement> {
    const session = await requireRole([Role.ADMIN])
    const sessionPromise = Promise.resolve(session)

    // Process search params
    const processedSearchParams = searchParams.then((params) => ({
        employeeID: params.employeeID,
        month: params.month,
    }))

    // Fetch employees
    const employeesPromise = sessionPromise.then((session) =>
        getEmployees(session),
    )

    return (
        <main className="p-4 md:p-10 mx-auto max-w-7xl">
            <PageHeader
                title="Snapshot Gaji"
                description="Lihat dan kelola snapshot gaji karyawan."
            />

            <SnapshotsPageClient
                employeesPromise={employeesPromise}
                sessionPromise={sessionPromise}
                searchParamsPromise={processedSearchParams}
            />
        </main>
    )
}
