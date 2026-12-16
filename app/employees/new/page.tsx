import { Role } from "@/lib/api/auth"
import { requireRole } from "@/lib/require-role"
import { Metadata } from "next"
import { EmployeeForm } from "./form"
import { PageHeader } from "@/components/page-header"

export const metadata: Metadata = {
    title: "Tambah Karyawan",
    description: "Tambah karyawan baru ke sistem",
}

export default async function NewEmployeePage(): Promise<React.ReactElement> {
    await requireRole([Role.ADMIN])

    return (
        <main className="p-4 md:p-10 mx-auto max-w-7xl">
            <PageHeader
                title="Tambah Karyawan"
                description="Buat karyawan baru dan atur gaji per shift mereka."
                back={{ href: "/employees", label: "Data Karyawan" }}
            />
            <div className="max-w-2xl">
                <EmployeeForm />
            </div>
        </main>
    )
}
