import { Metadata } from "next"
import { redirect } from "next/navigation"
import { PageHeader } from "@/components/page-header"
import { Role } from "@/lib/api/auth"
import { getEmployees } from "@/lib/api/employee"
import { isMonth } from "@/lib/ed-sales"
import { defaultSalaryMonth } from "@/lib/employee-debts"
import { requireRole } from "@/lib/require-role"
import { SearchParams } from "@/types/search-params"
import { KasbonPageClient } from "./kasbon-page-client"

export const metadata: Metadata = {
    title: "Kasbon Karyawan",
    description: "Potong kasbon karyawan dari gajinya.",
}

export default async function KasbonPage({
    searchParams,
}: {
    searchParams: SearchParams
}): Promise<React.ReactElement> {
    const session = await requireRole([Role.ADMIN])

    const { month } = await searchParams
    if (!isMonth(month)) {
        // In the URL, or the picker would pick by the browser's time zone.
        redirect(`/salary/kasbon?month=${defaultSalaryMonth(new Date())}`)
    }

    return (
        <main className="mx-auto max-w-7xl p-4 md:p-10">
            <PageHeader
                title="Kasbon Karyawan"
                description="Ambil kasbon dari jurnal Piutang Pegawai di Vmedis, lalu potong dari gaji karyawan."
                print={false}
            />
            <KasbonPageClient key={month} month={month} employeesPromise={getEmployees(session)} />
        </main>
    )
}
