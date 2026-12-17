import { Metadata } from "next"
import { Suspense } from "react"
import { SearchParams } from "@/types/search-params"
import { DateRangePicker } from "@/components/date-range-picker/date-range-picker"
import { PageHeader } from "@/components/page-header"
import { Skeleton } from "@/components/ui/skeleton"
import { auth } from "@/lib/auth"
import { Employee, getEmployees } from "@/lib/api/employee"
import { getWorkLogs, getWorkTypes, WorkLog, WorkType } from "@/lib/api/work"
import { currentMonthRange } from "@/lib/date-range"
import { jakartaDate } from "@/lib/work-logs"
import { AddWorkLog, AddWorkLogFallback } from "./add-work-log"
import { WorkLogsReport } from "./report"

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

    const workLogsPromise = Promise.all([sessionPromise, searchParams]).then(
        ([session, searchParams]) =>
            getWorkLogs(searchParams.from, searchParams.until, session),
    )
    const employeesPromise = sessionPromise.then((session) =>
        getEmployees(session),
    )
    const workTypesPromise = sessionPromise.then((session) =>
        getWorkTypes(session),
    )

    return (
        // On phones, room for the fixed Tambah laporan button.
        <main className="mx-auto max-w-7xl p-4 max-md:pb-28 md:p-10 print:pb-0">
            <PageHeader
                title="Laporan Pekerjaan"
                description={
                    <Suspense fallback="Pekerjaan yang dicatat karyawan per hari.">
                        <EntryCount workLogsPromise={workLogsPromise} />
                    </Suspense>
                }
                actions={
                    <Suspense fallback={<AddWorkLogFallback />}>
                        <AddWorkLog
                            employeesPromise={employeesPromise}
                            workTypesPromise={workTypesPromise}
                        />
                    </Suspense>
                }
            >
                <DateRangePicker defaultDateRangeType="Bulan ini" />
            </PageHeader>

            <Suspense fallback={<WorkLogsFallback />}>
                <Report
                    workLogsPromise={workLogsPromise}
                    workTypesPromise={workTypesPromise}
                    employeesPromise={employeesPromise}
                />
            </Suspense>
        </main>
    )
}

async function EntryCount({
    workLogsPromise,
}: {
    workLogsPromise: Promise<WorkLog[]>
}): Promise<React.ReactElement> {
    const logs = await workLogsPromise
    return <>{logs.length} catatan pada rentang ini.</>
}

async function Report({
    workLogsPromise,
    workTypesPromise,
    employeesPromise,
}: {
    workLogsPromise: Promise<WorkLog[]>
    workTypesPromise: Promise<WorkType[]>
    employeesPromise: Promise<Employee[]>
}): Promise<React.ReactElement> {
    const [logs, workTypes, employees] = await Promise.all([
        workLogsPromise,
        workTypesPromise,
        employeesPromise,
    ])
    return (
        <WorkLogsReport
            logs={logs}
            workTypes={workTypes}
            employees={employees}
            today={jakartaDate(new Date())}
        />
    )
}

function WorkLogsFallback(): React.ReactElement {
    return (
        <div className="flex flex-col gap-5" aria-busy="true">
            <Skeleton className="h-[88px] w-full rounded-2xl" />
            <Skeleton className="h-10 w-full md:w-96" />
            <Skeleton className="h-72 w-full rounded-xl" />
        </div>
    )
}
