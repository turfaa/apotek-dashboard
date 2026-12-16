import { Role } from "@/lib/api/auth"
import { requireRole } from "@/lib/require-role"
import { getEmployees } from "@/lib/api/employee"
import { ExtraInfosPageClient } from "./extra-infos-page-client"
import { Metadata } from "next"
import { PageHeader } from "@/components/page-header"

export const metadata: Metadata = {
    title: "Informasi Tambahan Gaji",
    description: "Kelola informasi tambahan gaji untuk setiap karyawan per bulan.",
}

interface ExtraInfosPageProps {
    searchParams: Promise<{
        employeeID?: string
        month?: string
    }>
}

export default async function ExtraInfosPage({
    searchParams,
}: ExtraInfosPageProps): Promise<React.ReactElement> {
    const session = await requireRole([Role.ADMIN])
    const sessionPromise = Promise.resolve(session)

    // Get default month (previous month)
    const defaultMonth = new Date()
    defaultMonth.setMonth(defaultMonth.getMonth() - 1)
    const defaultMonthString = defaultMonth.toISOString().slice(0, 7) // YYYY-MM format

    // Process search params
    const processedSearchParams = searchParams.then((params) => ({
        employeeID: params.employeeID,
        month: params.month || defaultMonthString,
    }))

    // Fetch employees
    const employeesPromise = sessionPromise.then((session) =>
        getEmployees(session),
    )

    return (
        <main className="p-4 md:p-10 mx-auto max-w-7xl">
            <PageHeader
                title="Informasi Tambahan Gaji"
                description="Kelola informasi tambahan gaji untuk setiap karyawan per bulan."
            />

            <ExtraInfosPageClient
                employeesPromise={employeesPromise}
                sessionPromise={sessionPromise}
                searchParamsPromise={processedSearchParams}
            />
        </main>
    )
}
