import { Metadata } from "next"
import { AttendanceTypeForm } from "./form"
import { auth } from "@/lib/auth"
import { use } from "react"
import { PageHeader } from "@/components/page-header"

export const metadata: Metadata = {
    title: "Tambah Jenis Kehadiran",
    description: "Tambah jenis kehadiran baru ke sistem",
}

export default function NewAttendanceTypePage() {
    const session = use(auth())

    return (
        <main className="p-4 md:p-10 mx-auto max-w-7xl">
            <PageHeader
                title="Tambah Jenis Kehadiran"
                description="Buat jenis kehadiran baru dan atur tipe pembayarannya."
                back={{ href: "/attendances/types", label: "Jenis Kehadiran" }}
            />
            <div className="max-w-2xl">
                <AttendanceTypeForm session={session} />
            </div>
        </main>
    )
}
