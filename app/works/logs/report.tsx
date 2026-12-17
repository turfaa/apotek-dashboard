"use client"

import { parseAsInteger, parseAsStringLiteral, useQueryStates } from "nuqs"
import { Printer } from "lucide-react"
import { useState } from "react"
import { Table as CuiTable } from "@/cui/components"
import { EmptyState } from "@/components/empty-state"
import { ListFilters } from "@/components/list-filters"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import { Employee } from "@/lib/api/employee"
import { WorkLog, WorkType } from "@/lib/api/work"
import { rupiah } from "@/lib/rupiah"
import { cn } from "@/lib/utils"
import {
    countByWorkType,
    dayLabel,
    filterWorkLogs,
    groupByDay,
    summarizeByEmployee,
    timeLabel,
    WorkTypeCount,
} from "@/lib/work-logs"
import { DeleteWorkLogDialog } from "./delete-dialog"

const views = [
    { value: "hari", label: "Per hari" },
    { value: "karyawan", label: "Per karyawan" },
] as const

const ALL = "all"

export interface WorkLogsReportProps {
    logs: WorkLog[]
    workTypes: WorkType[]
    employees: Employee[]
    // YYYY-MM-DD in Jakarta, from the server, so both renders agree.
    today: string
}

// Laporan Pekerjaan (FR-30): counts per kind of work, then the entries per
// day or the totals per employee.
export function WorkLogsReport({
    logs,
    workTypes,
    employees,
    today,
}: WorkLogsReportProps): React.ReactElement {
    const [{ view, type, employee }, setParams] = useQueryStates({
        view: parseAsStringLiteral(views.map((v) => v.value)).withDefault("hari"),
        type: parseAsInteger,
        employee: parseAsInteger,
    })
    // Not in the URL: it can be a patient's name.
    const [query, setQuery] = useState("")

    const counts = countByWorkType(logs, workTypes)

    if (logs.length === 0) {
        return (
            <div className="rounded-lg border">
                <EmptyState
                    title="Belum ada laporan pekerjaan pada rentang ini"
                    description="Pilih rentang tanggal lain, atau tekan Tambah laporan."
                />
            </div>
        )
    }

    const reset = () => {
        setQuery("")
        void setParams({ type: null, employee: null })
    }

    return (
        <div className="flex flex-col gap-5">
            <WorkTypeTiles
                counts={counts}
                selected={view === "hari" ? type : null}
                onSelect={(id) => void setParams({ view: "hari", type: id })}
            />

            <div className="flex flex-col gap-3 md:flex-row md:items-center print:hidden">
                <div
                    role="group"
                    aria-label="Tampilan"
                    className="flex rounded-lg bg-muted p-1"
                >
                    {views.map(({ value, label }) => (
                        <button
                            key={value}
                            type="button"
                            aria-pressed={view === value}
                            onClick={() => void setParams({ view: value })}
                            className={cn(
                                "h-11 flex-1 whitespace-nowrap rounded-md px-4 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:h-8",
                                view === value
                                    ? "bg-background font-semibold shadow"
                                    : "hover:bg-background/50",
                            )}
                        >
                            {label}
                        </button>
                    ))}
                </div>

                {view === "hari" && (
                    <ListFilters
                        className="md:flex-1"
                        activeCount={employee === null ? 0 : 1}
                        search={
                            <Input
                                aria-label="Cari pasien atau hasil"
                                placeholder="Cari pasien atau hasil"
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                            />
                        }
                    >
                        <EmployeeFilter
                            employees={employees}
                            logs={logs}
                            value={employee}
                            onChange={(id) => void setParams({ employee: id })}
                        />
                    </ListFilters>
                )}
            </div>

            {view === "hari" ? (
                <DayList
                    logs={filterWorkLogs(logs, {
                        workTypeID: type,
                        employeeID: employee,
                        query,
                    })}
                    employees={employees}
                    today={today}
                    onReset={reset}
                />
            ) : (
                <EmployeeSummary
                    logs={logs}
                    counts={counts}
                    onOpen={(id) => {
                        setQuery("")
                        void setParams({ view: "hari", type: null, employee: id })
                    }}
                />
            )}
        </div>
    )
}

function WorkTypeTiles({
    counts,
    selected,
    onSelect,
}: {
    counts: WorkTypeCount[]
    selected: number | null
    onSelect: (id: number | null) => void
}): React.ReactElement {
    return (
        <div
            role="group"
            aria-label="Jenis pekerjaan"
            className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border bg-border md:grid-cols-[repeat(auto-fit,minmax(160px,1fr))]"
        >
            {counts.map(({ id, name, count }) => {
                const on = id === selected
                return (
                    <button
                        key={id}
                        type="button"
                        aria-pressed={on}
                        onClick={() => onSelect(on ? null : id)}
                        className={cn(
                            "flex min-w-0 flex-col justify-between gap-0.5 border-b-[3px] px-4 pb-3 pt-3.5 text-left text-sm transition-colors last:odd:max-md:col-span-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                            on
                                ? "border-highlight bg-muted"
                                : "border-transparent bg-background bg-clip-border hover:bg-muted",
                        )}
                    >
                        <span className="text-muted-foreground [overflow-wrap:anywhere]">
                            {name}
                        </span>
                        <span className="text-2xl font-semibold tracking-tight tabular-nums">
                            {count}
                        </span>
                    </button>
                )
            })}
        </div>
    )
}

function EmployeeFilter({
    employees,
    logs,
    value,
    onChange,
}: {
    employees: Employee[]
    logs: WorkLog[]
    value: number | null
    onChange: (id: number | null) => void
}): React.ReactElement {
    // Active employees, and whoever has entries in this period.
    const names = new Map<number, string>()
    for (const e of employees) {
        if (e.isActive || e.id === value) names.set(e.id, e.name)
    }
    for (const { employee } of logs) names.set(employee.id, employee.name)
    const options = [...names].sort((a, b) => a[1].localeCompare(b[1], "id"))

    return (
        <Select
            value={value === null ? ALL : String(value)}
            onValueChange={(v) => onChange(v === ALL ? null : Number(v))}
        >
            <SelectTrigger aria-label="Karyawan" className="md:w-60">
                <SelectValue placeholder="Semua karyawan" />
            </SelectTrigger>
            <SelectContent>
                <SelectItem value={ALL}>Semua karyawan</SelectItem>
                {options.map(([id, name]) => (
                    <SelectItem key={id} value={String(id)}>
                        {name}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    )
}

function DayList({
    logs,
    employees,
    today,
    onReset,
}: {
    logs: WorkLog[]
    employees: Employee[]
    today: string
    onReset: () => void
}): React.ReactElement {
    if (logs.length === 0) {
        return (
            <EmptyState
                title="Tidak ada catatan yang cocok."
                action={
                    <Button variant="outline" onClick={onReset}>
                        Reset filter
                    </Button>
                }
            />
        )
    }

    return (
        <div className="flex flex-col gap-5">
            {groupByDay(logs).map(({ date, logs }) => (
                <section key={date} className="flex flex-col gap-2">
                    <h2 className="flex items-baseline justify-between gap-3 font-semibold">
                        {dayLabel(date, today)}
                        <span className="text-sm font-normal text-muted-foreground">
                            {logs.length} catatan
                        </span>
                    </h2>
                    <ul className="@container divide-y rounded-xl border">
                        {logs.map((log) => (
                            <LogRow key={log.id} log={log} employees={employees} />
                        ))}
                    </ul>
                </section>
            ))}
        </div>
    )
}

// One entry: stacked like a card on phones, in columns from 36rem of room
// (by container, so printouts get the columns too).
function LogRow({
    log,
    employees,
}: {
    log: WorkLog
    employees: Employee[]
}): React.ReactElement {
    const time = timeLabel(log.createdAt)
    return (
        <li className="flex items-center gap-1 py-2.5 pl-3 pr-1 text-sm break-inside-avoid @xl:grid @xl:grid-cols-[3rem_minmax(0,1.2fr)_minmax(0,1.5fr)_minmax(0,1.2fr)_auto] @xl:gap-4 @xl:py-2 @xl:pl-4 @xl:pr-2">
            <div className="flex min-w-0 flex-1 flex-col gap-1 @xl:contents">
                <span className="text-base font-semibold [overflow-wrap:anywhere] @xl:order-2 @xl:text-sm">
                    {log.patientName}
                </span>
                <ul className="flex flex-col gap-1 @xl:order-3">
                    {log.units.map((unit) => (
                        <li key={unit.id} className="[overflow-wrap:anywhere]">
                            <span className="text-muted-foreground">
                                {unit.workType.name}
                            </span>{" "}
                            <span className="font-semibold tabular-nums">
                                {unit.workOutcome} {unit.workType.outcomeUnit}
                            </span>
                        </li>
                    ))}
                </ul>
                <div className="text-muted-foreground @xl:contents">
                    <time
                        dateTime={log.createdAt.toISOString()}
                        className="tabular-nums @xl:order-1"
                    >
                        {time}
                    </time>
                    <span className="@xl:hidden">, </span>
                    <span className="[overflow-wrap:anywhere] @xl:order-4 @xl:text-foreground">
                        {log.employee.name}
                    </span>
                </div>
            </div>
            <div className="flex shrink-0 justify-end @xl:order-5 print:hidden">
                <Button
                    asChild
                    variant="ghost"
                    size="icon"
                    className="size-11 md:size-9"
                >
                    <a
                        href={`/api/work-logs/${log.id}/for-patient`}
                        target="_blank"
                        aria-label={`Cetak untuk pasien ${log.patientName}`}
                        title="Cetak untuk pasien"
                    >
                        <Printer className="h-4 w-4" />
                    </a>
                </Button>
                <DeleteWorkLogDialog
                    workLogId={log.id}
                    patientName={log.patientName}
                    employees={employees}
                />
            </div>
        </li>
    )
}

function EmployeeSummary({
    logs,
    counts,
    onOpen,
}: {
    logs: WorkLog[]
    counts: WorkTypeCount[]
    onOpen: (employeeID: number) => void
}): React.ReactElement {
    const rows = summarizeByEmployee(logs)
    const sum = (pick: (row: (typeof rows)[number]) => number) =>
        rows.reduce((total, row) => total + pick(row), 0)
    const numbers = counts.length + 3

    return (
        <div className="md:rounded-xl md:border print:border">
            <CuiTable
                table={{
                    header: [
                        "Karyawan",
                        "Catatan",
                        ...counts.map((c) => c.name),
                        "Total kerja",
                        "Kompensasi",
                    ],
                    align: ["left", ...Array(numbers).fill("right")],
                    rows: rows.map((row) => ({
                        id: String(row.employeeID),
                        columns: [
                            <span key="name" className="font-semibold">
                                {row.name}
                            </span>,
                            row.entries,
                            ...counts.map((c) => row.work.get(c.id) ?? "–"),
                            <span key="total" className="font-semibold">
                                {row.total}
                            </span>,
                            rupiah.format(row.compensation),
                        ],
                    })),
                    footer: [
                        "Total",
                        sum((r) => r.entries),
                        ...counts.map((c) => c.count),
                        sum((r) => r.total),
                        rupiah.format(sum((r) => r.compensation)),
                    ],
                }}
                rowActions={[
                    (id) => (
                        <Button
                            key={id}
                            variant="link"
                            className="h-11 px-2 text-link md:h-8 print:hidden"
                            aria-label={`Lihat catatan ${rows.find((r) => String(r.employeeID) === id)?.name ?? ""}`}
                            onClick={() => onOpen(Number(id))}
                        >
                            Lihat
                        </Button>
                    ),
                ]}
            />
        </div>
    )
}
