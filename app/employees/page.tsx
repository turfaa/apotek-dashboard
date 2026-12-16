import { Metadata } from "next"
import { getEmployees } from "@/lib/api/employee"
import { DataTable } from "./data-table"
import { columns } from "./columns"
import { Button } from "@/components/ui/button"
import { Plus } from "lucide-react"
import Link from "next/link"
import { Role } from "@/lib/api/auth"
import { requireRole } from "@/lib/require-role"
import { PageHeader } from "@/components/page-header"

export const metadata: Metadata = {
    title: "Data Karyawan",
    description: "Kelola karyawan dan gaji per shift mereka",
}

export default async function EmployeesPage(): Promise<React.ReactElement> {
    const session = await requireRole([Role.ADMIN])
    const employees = getEmployees(session)

    return (
        <main className="p-4 md:p-10 mx-auto max-w-7xl">
            <PageHeader
                title="Data Karyawan"
                description="Kelola karyawan dan gaji per shift mereka di sini."
                actions={
                    <Button asChild>
                        <Link href="/employees/new">
                            <Plus className="mr-2 h-4 w-4" />
                            Tambah Karyawan
                        </Link>
                    </Button>
                }
            />
            <DataTable columns={columns} dataPromise={employees} />
        </main>
    )
}
