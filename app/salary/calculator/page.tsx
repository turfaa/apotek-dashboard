import { Role } from "@/lib/api/auth"
import { requireRole } from "@/lib/require-role"
import { getEmployees } from "@/lib/api/employee"
import { SalaryPageClient } from "./salary-page-client"
import { Metadata } from "next"
import { PageHeader } from "@/components/page-header"

export const metadata: Metadata = {
    title: "Kalkulator Gaji",
    description: "Kalkulator gaji karyawan",
}

interface SalaryCalculatorPageProps {
    searchParams: Promise<{
        month?: string
        employeeID?: string
    }>
}

export default async function SalaryCalculatorPage({
    searchParams,
}: SalaryCalculatorPageProps): Promise<React.ReactElement> {
    const session = await requireRole([Role.ADMIN])
    const sessionPromise = Promise.resolve(session)

    // Get default month (previous month)
    const defaultMonth = new Date()
    defaultMonth.setMonth(defaultMonth.getMonth() - 1)
    const defaultMonthString = defaultMonth.toISOString().slice(0, 7) // YYYY-MM format

    // Process search params
    const processedSearchParams = searchParams.then((params) => ({
        month: params.month || defaultMonthString,
        employeeID: params.employeeID,
    }))

    // Fetch employees
    const employeesPromise = sessionPromise.then((session) =>
        getEmployees(session),
    )

    return (
        <main className="p-4 md:p-10 mx-auto max-w-7xl">
            <PageHeader
                title="Kalkulator Gaji"
                description="Hitung gaji bulanan karyawan di sini."
            />

            <SalaryPageClient
                employeesPromise={employeesPromise}
                sessionPromise={sessionPromise}
                searchParamsPromise={processedSearchParams}
            />
        </main>
    )
}
