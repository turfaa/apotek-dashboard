import { Metadata } from "next"
import { getWorkTypes } from "@/lib/api/work"
import { DataTable } from "./data-table"
import { columns } from "./columns"
import { Button } from "@/components/ui/button"
import { Plus } from "lucide-react"
import Link from "next/link"
import { auth } from "@/lib/auth"
import { PageHeader } from "@/components/page-header"

export const metadata: Metadata = {
    title: "Jenis Pekerjaan",
    description: "Kelola jenis pekerjaan dan pengali gaji",
}

export default function WorkTypesPage(): React.ReactElement {
    const workTypesPromise = auth().then((session) => getWorkTypes(session))

    return (
        <main className="p-4 md:p-10 mx-auto max-w-7xl">
            <PageHeader
                title="Jenis Pekerjaan"
                description="Kelola jenis pekerjaan dan pengali gaji di sini."
                actions={
                    <Button asChild>
                        <Link href="/works/types/new">
                            <Plus className="mr-2 h-4 w-4" />
                            Tambah Jenis Pekerjaan
                        </Link>
                    </Button>
                }
            />
            <DataTable columns={columns} dataPromise={workTypesPromise} />
        </main>
    )
}
