import { Button } from "@/components/ui/button"
import { Plus } from "lucide-react"
import { Metadata } from "next"
import { Suspense } from "react"
import { SearchParams } from "@/types/search-params"
import { DateRangePicker } from "@/components/date-range-picker/date-range-picker"
import { WorkLogsTable, WorkLogsTableSkeleton } from "./table"
import { WorkLogsSummary, WorkLogsSummarySkeleton } from "./summary"
import { AddWorkLogDialog } from "./add-dialog"
import { auth } from "@/lib/auth"
import { getWorkLogs, getWorkTypes } from "@/lib/api/work"
import { getEmployees } from "@/lib/api/employee"
import { currentMonthRange } from "@/lib/date-range"
import { PageHeader } from "@/components/page-header"

export const metadata: Metadata = {
    title: "Laporan Pekerjaan",
    description: "Kelola laporan pekerjaan karyawan",
}

export interface WorkLogsProps {
    searchParams: SearchParams
}

export default function WorkLogs(props: WorkLogsProps): React.ReactElement {
    const sessionPromise = auth()

    // If no dates provided, use current month
    const searchParams = props.searchParams.then((searchParams) => {
        if (!searchParams.from && !searchParams.until) {
            const { from, until } = currentMonthRange()
            searchParams.from = from
            searchParams.until = until
        }

        return searchParams
    })

    const workLogsPromise = Promise.all([sessionPromise, searchParams])
        .then(([session, searchParams]) =>
            getWorkLogs(searchParams.from, searchParams.until, session),
        )
        .then((logs) =>
            logs.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()),
        )

    const employeesPromise = sessionPromise.then((session) =>
        getEmployees(session),
    )
    const workTypesPromise = sessionPromise.then((session) =>
        getWorkTypes(session),
    )

    return (
        <main className="p-4 md:p-10 mx-auto max-w-7xl">
            <PageHeader
                title="Laporan Pekerjaan"
                description="Pekerjaan yang dicatat karyawan per hari."
                actions={
                    <Suspense
                        fallback={
                            <Button disabled>
                                <Plus className="mr-2 h-4 w-4" /> Tambah Laporan
                            </Button>
                        }
                    >
                        <AddWorkLogDialog
                            sessionPromise={sessionPromise}
                            employeesPromise={employeesPromise}
                            workTypesPromise={workTypesPromise}
                        >
                            <Button>
                                <Plus className="mr-2 h-4 w-4" />
                                Tambah Laporan
                            </Button>
                        </AddWorkLogDialog>
                    </Suspense>
                }
            >
                <DateRangePicker defaultDateRangeType="Bulan ini" />
            </PageHeader>

            <Suspense fallback={<WorkLogsSummarySkeleton />}>
                <WorkLogsSummary workLogsPromise={workLogsPromise} />
            </Suspense>

            <Suspense fallback={<WorkLogsTableSkeleton />}>
                <WorkLogsTable
                    workLogsPromise={workLogsPromise}
                    employeesPromise={employeesPromise}
                />
            </Suspense>
        </main>
    )
}
