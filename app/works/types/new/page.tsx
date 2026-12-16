import { Metadata } from "next"
import { WorkTypeForm } from "./form"
import { auth } from "@/lib/auth"
import { use } from "react"
import { PageHeader } from "@/components/page-header"

export const metadata: Metadata = {
    title: "Tambah Jenis Pekerjaan",
    description: "Tambah jenis pekerjaan baru ke sistem",
}

export default function NewWorkTypePage() {
    const session = use(auth())

    return (
        <main className="p-4 md:p-10 mx-auto max-w-7xl">
            <PageHeader
                title="Tambah Jenis Pekerjaan"
                description="Buat jenis pekerjaan baru dan atur pengali gajinya."
                back={{ href: "/works/types", label: "Jenis Pekerjaan" }}
            />
            <div className="max-w-2xl">
                <WorkTypeForm session={session} />
            </div>
        </main>
    )
}
