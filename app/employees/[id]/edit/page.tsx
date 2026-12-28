import { Metadata } from "next"
import { notFound } from "next/navigation"
import { getEmployee } from "@/lib/api/employee"
import { getBankAccount } from "@/lib/api/salary"
import { getVmedisAccounts } from "@/lib/api/ed-sales"
import { Role } from "@/lib/api/auth"
import { requireRole } from "@/lib/require-role"
import { EditEmployeeForm } from "./form"
import { PageHeader } from "@/components/page-header"

export const metadata: Metadata = {
    title: "Edit Karyawan",
    description: "Edit data karyawan",
}

interface EditEmployeePageProps {
    params: Promise<{ id: string }>
}

export default async function EditEmployeePage({
    params,
}: EditEmployeePageProps): Promise<React.ReactElement> {
    const session = await requireRole([Role.ADMIN])
    const { id } = await params
    const employeeID = Number(id)
    if (!Number.isInteger(employeeID) || employeeID <= 0) {
        notFound()
    }

    const [employee, bankAccount, vmedisAccounts] = await Promise.all([
        getEmployee(employeeID, session),
        getBankAccount(employeeID, session),
        getVmedisAccounts(session),
    ])

    return (
        <main className="p-4 md:p-10 mx-auto max-w-7xl">
            <PageHeader
                title="Edit Karyawan"
                description="Ubah data karyawan, gaji per shift, email, akun Vmedis dan rekening bank mereka."
                back={{ href: "/employees", label: "Data Karyawan" }}
            />
            <div className="max-w-4xl">
                <EditEmployeeForm employee={employee} bankAccount={bankAccount} vmedisAccounts={vmedisAccounts} />
            </div>
        </main>
    )
}
