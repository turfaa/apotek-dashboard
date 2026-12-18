import { Metadata } from "next"
import { Suspense } from "react"
import MonthPicker from "@/components/month-picker"
import { PageHeader } from "@/components/page-header"
import { Skeleton } from "@/components/ui/skeleton"
import { Role } from "@/lib/api/auth"
import { EDSalesMonth, getEDSalesMonth } from "@/lib/api/ed-sales"
import { Employee, getEmployees } from "@/lib/api/employee"
import { isMonth, jakartaDay, jakartaMonth } from "@/lib/ed-sales"
import { requireRole } from "@/lib/require-role"
import { SearchParams } from "@/types/search-params"
import { AddEDSale, AddEDSaleFallback } from "./add-ed-sale"
import { EDSalesReport } from "./report"

export const metadata: Metadata = {
    title: "Penjualan Barang ED",
    description: "Penjualan obat mendekati kedaluwarsa dan bonusnya",
}

export default async function EDSalesPage({
    searchParams,
}: {
    searchParams: SearchParams
}): Promise<React.ReactElement> {
    const session = await requireRole([Role.ADMIN, Role.STAFF])
    const isAdmin = session?.user?.role === Role.ADMIN

    const params = await searchParams
    const today = jakartaDay(new Date())
    const month = isMonth(params.month) ? params.month : jakartaMonth(new Date())

    const reportPromise = getEDSalesMonth(month, session)
    const employeesPromise = getEmployees(session)

    return (
        // On phones, room for the fixed Tambah penjualan ED button.
        <main className="mx-auto max-w-7xl p-4 max-md:pb-28 md:p-10 print:pb-0">
            <PageHeader
                title="Penjualan Barang ED"
                description="Penjualan obat mendekati kedaluwarsa yang diberi diskon. Bonusnya masuk ke gaji."
                actions={
                    <Suspense fallback={<AddEDSaleFallback />}>
                        <AddEDSale employeesPromise={employeesPromise} today={today} />
                    </Suspense>
                }
            >
                <MonthPicker defaultTo="current" />
            </PageHeader>

            <Suspense key={month} fallback={<ReportFallback />}>
                <Report
                    reportPromise={reportPromise}
                    employeesPromise={employeesPromise}
                    isAdmin={isAdmin}
                />
            </Suspense>
        </main>
    )
}

async function Report({
    reportPromise,
    employeesPromise,
    isAdmin,
}: {
    reportPromise: Promise<EDSalesMonth>
    employeesPromise: Promise<Employee[]>
    isAdmin: boolean
}): Promise<React.ReactElement> {
    const [report, employees] = await Promise.all([reportPromise, employeesPromise])
    return <EDSalesReport report={report} employees={employees} isAdmin={isAdmin} />
}

function ReportFallback(): React.ReactElement {
    return (
        <div className="flex flex-col gap-5" aria-busy="true">
            <Skeleton className="h-[104px] w-full rounded-xl" />
            <Skeleton className="h-48 w-full rounded-xl" />
            <Skeleton className="h-72 w-full rounded-xl" />
        </div>
    )
}
