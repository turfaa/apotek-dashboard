import { Metadata } from "next"
import { getAttendanceTypes } from "@/lib/api/attendance"
import { getEmployees } from "@/lib/api/employee"
import { auth } from "@/lib/auth"
import { AttendanceTable } from "./index"
import MonthPicker from "@/components/month-picker"
import { use } from "react"
import { PageHeader } from "@/components/page-header"

export const metadata: Metadata = {
    title: "Kehadiran",
    description: "Kelola kehadiran karyawan",
}

export default function AttendancesPage(): React.ReactElement {
    const sessionPromise = auth()
    const employeesPromise = sessionPromise.then((session) =>
        getEmployees(session),
    )
    const attendanceTypesPromise = sessionPromise.then((session) =>
        getAttendanceTypes(session),
    )

    return (
        <main className="p-4 md:p-10 mx-auto max-w-7xl">
            <PageHeader
                title="Kehadiran"
                description="Kelola kehadiran karyawan di sini."
            >
                <MonthPicker defaultTo="current" />
            </PageHeader>

            <p className="mb-4 text-sm text-muted-foreground print:hidden">
                Klik sel bulan lalu, bulan ini, atau bulan depan untuk mengubah
                kehadiran. Baris terakhir berisi total tiap karyawan.
            </p>

            <AttendanceTable
                session={use(sessionPromise)}
                employees={use(employeesPromise)}
                attendanceTypes={use(attendanceTypesPromise)}
            />
        </main>
    )
}
