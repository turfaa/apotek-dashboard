import { Metadata } from "next"
import { redirect } from "next/navigation"
import { Suspense } from "react"
import MonthPicker from "@/components/month-picker"
import { PageHeader } from "@/components/page-header"
import { Role } from "@/lib/api/auth"
import { getEmployees } from "@/lib/api/employee"
import { jakartaMonth } from "@/lib/ed-sales"
import { monthEndLabel, salaryMonthFrom } from "@/lib/leave-conversions"
import { requireRole } from "@/lib/require-role"
import { SearchParams } from "@/types/search-params"
import { LeaveConversionsFallback, LeaveConversionsPageClient } from "./leave-conversions-page-client"

export const metadata: Metadata = {
    title: "Uangkan Cuti",
    description: "Bayarkan sisa cuti karyawan lewat gaji",
}

export default async function LeaveConversionsPage({
    searchParams,
}: {
    searchParams: SearchParams
}): Promise<React.ReactElement> {
    const session = await requireRole([Role.ADMIN])

    const params = await searchParams
    const now = new Date()
    const month = salaryMonthFrom(params.month, now)
    if (params.month !== month) {
        redirect(`/salary/leave-conversions?month=${month}${params.print === "true" ? "&print=true" : ""}`)
    }

    const employeesPromise = getEmployees(session)

    return (
        <main className="mx-auto max-w-7xl p-4 md:p-10">
            <PageHeader
                title="Uangkan Cuti"
                description="Bayarkan sisa cuti karyawan lewat gaji. 1 hari cuti = 1 fee shift."
            >
                <div className="flex flex-col gap-4 md:flex-row md:items-end md:gap-6">
                    <div className="flex flex-col gap-2">
                        <span className="text-sm font-medium">Masuk ke gaji bulan</span>
                        <MonthPicker maxDate={new Date(`${jakartaMonth(now)}-15`)} />
                    </div>
                    <p className="max-w-xl text-sm text-muted-foreground">
                        Jatah cuti otomatis yang masuk setelah {monthEndLabel(month)} tidak ikut diuangkan. Jatah itu
                        tetap menjadi sisa cuti karyawan.
                    </p>
                </div>
            </PageHeader>

            <Suspense key={month} fallback={<LeaveConversionsFallback />}>
                <LeaveConversionsPageClient month={month} employeesPromise={employeesPromise} />
            </Suspense>
        </main>
    )
}
