"use client"

import { useSearchParams } from "next/navigation"
import { useEffect, useState, useMemo, useCallback } from "react"
import { format, addMonths, subMonths, parseISO } from "date-fns"
import { id } from "date-fns/locale"
import {
    Table,
    TableHeader,
    TableBody,
    TableHead,
    TableRow,
    TableCell,
    TableFooter,
} from "@/components/ui/table"
import { AttendanceEditDialog } from "./index"
import {
    Attendance,
    AttendanceType,
    AttendancesAtDate,
    upsertAttendance,
    EmployeeAttendanceSummary,
    PayableType,
} from "@/lib/api/attendance"
import { Button } from "@/components/ui/button"
import { getAttendances } from "@/lib/api/attendance"
import { Employee } from "@/lib/api/employee"
import { cn } from "@/lib/utils"
import { toast } from "sonner"
import { Session } from "next-auth"
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/components/ui/tooltip"

interface AttendanceTableProps {
    session: Session | null
    employees: Employee[]
    attendanceTypes: AttendanceType[]
}

interface AttendanceCellData {
    employeeID: number
    date: string
    attendance?: Attendance
    isMutable: boolean
}

export function AttendanceTable({
    session,
    employees,
    attendanceTypes,
}: AttendanceTableProps) {
    const searchParams = useSearchParams()
    const monthParam = searchParams.get("month")

    // Captured once per mount so the fallback month stays stable across renders.
    const [today] = useState(() => new Date())

    // Memoize the month to prevent unnecessary re-renders
    const currentMonth = useMemo(() => {
        return monthParam ? parseISO(monthParam + "-01") : today
    }, [monthParam, today])

    const [attendances, setAttendances] = useState<AttendancesAtDate[]>([])
    const [employeeSummaries, setEmployeeSummaries] = useState<
        EmployeeAttendanceSummary[]
    >([])
    const [isLoading, setIsLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [selectedCell, setSelectedCell] = useState<AttendanceCellData | null>(
        null,
    )
    // Bumped by Coba lagi to load the month again.
    const [attempt, setAttempt] = useState(0)
    const todayDate = format(today, "yyyy-MM-dd")

    // Memoize filtered employees to prevent unnecessary re-filtering
    const filteredEmployees = useMemo(() => {
        return employees.filter((emp) => emp.showInAttendances)
    }, [employees])

    // Load attendance data
    useEffect(() => {
        const loadData = async () => {
            try {
                setIsLoading(true)
                setError(null)

                // Load attendance data for the current month
                const attendanceData = await getAttendances(
                    format(currentMonth, "yyyy-MM"),
                )
                setAttendances(attendanceData.dailyAttendances || [])
                setEmployeeSummaries(attendanceData.employeeSummaries || [])
            } catch (error) {
                console.error("Error loading data:", error)
                setError("Gagal memuat data kehadiran. Silakan coba lagi.")
            } finally {
                setIsLoading(false)
            }
        }

        loadData()
    }, [currentMonth, session, attempt])

    // Generate dates for the current month
    const monthDates = useMemo(() => {
        const year = currentMonth.getFullYear()
        const month = currentMonth.getMonth()
        const daysInMonth = new Date(year, month + 1, 0).getDate()

        return Array.from({ length: daysInMonth }, (_, i) => {
            const date = new Date(year, month, i + 1)
            return format(date, "yyyy-MM-dd")
        })
    }, [currentMonth])

    // Check if a date is mutable (current month, next month, or last month)
    const isDateMutable = useCallback((dateStr: string): boolean => {
        const date = parseISO(dateStr)
        const now = new Date()
        const currentMonthStart = new Date(now.getFullYear(), now.getMonth(), 1)
        const lastMonthStart = subMonths(currentMonthStart, 1)
        const nextMonthStart = addMonths(currentMonthStart, 1)

        return date >= lastMonthStart && date < addMonths(nextMonthStart, 1)
    }, [])

    // Get attendance for a specific employee and date
    const getAttendance = useCallback(
        (employeeID: number, date: string): Attendance | undefined => {
            const dateAttendances = attendances.find((a) => a.date === date)
            return dateAttendances?.attendances.find(
                (a) => a.employeeID === employeeID,
            )
        },
        [attendances],
    )

    // Get summary for a specific employee
    const getEmployeeSummary = useCallback(
        (employeeID: number): EmployeeAttendanceSummary | undefined => {
            return employeeSummaries.find(
                (summary) => summary.employeeID === employeeID,
            )
        },
        [employeeSummaries],
    )

    // Handle cell click
    const handleCellClick = useCallback(
        (employeeID: number, date: string): void => {
            if (!isDateMutable(date)) return

            setSelectedCell({
                employeeID,
                date,
                attendance: getAttendance(employeeID, date),
                isMutable: true,
            })
        },
        [isDateMutable, getAttendance],
    )

    // Handle keyboard navigation
    const handleKeyDown = useCallback(
        (
            event: React.KeyboardEvent,
            employeeID: number,
            date: string,
        ): void => {
            if (event.key === "Enter" || event.key === " ") {
                event.preventDefault()
                handleCellClick(employeeID, date)
            }
        },
        [handleCellClick],
    )

    // Handle attendance update
    const handleAttendanceUpdate = useCallback(
        async (data: {
            employeeID: number
            date: string
            typeID: number
            overtimeHours: number
        }): Promise<void> => {
            try {
                // Use the upsert Attendance function from the API
                await upsertAttendance(
                    {
                        employeeID: data.employeeID,
                        date: data.date,
                        typeID: data.typeID,
                        overtimeHours: data.overtimeHours,
                    },
                    session,
                )

                // Refresh the data
                const newAttendanceData = await getAttendances(
                    format(currentMonth, "yyyy-MM"),
                    session,
                )
                setAttendances(newAttendanceData.dailyAttendances || [])
                setEmployeeSummaries(newAttendanceData.employeeSummaries || [])
                setSelectedCell(null)

                // Show success message
                toast.success("Kehadiran berhasil diperbarui")
            } catch (error) {
                console.error("Error updating attendance:", error)
                toast.error("Gagal memperbarui kehadiran. Silakan coba lagi.")
            }
        },
        [currentMonth, session],
    )

    if (isLoading) {
        return (
            <p className="py-8 text-center text-muted-foreground" aria-busy="true">
                Sedang memuat kehadiran...
            </p>
        )
    }

    if (error) {
        return (
            <div
                role="alert"
                className="flex flex-col items-start gap-3 rounded-2xl border p-6"
            >
                <p className="font-semibold">{error}</p>
                <Button
                    variant="outline"
                    onClick={() => setAttempt((n) => n + 1)}
                >
                    Coba lagi
                </Button>
            </div>
        )
    }

    if (filteredEmployees.length === 0) {
        return (
            <div className="text-center py-8">
                <p className="text-muted-foreground">
                    Tidak ada karyawan yang ditampilkan dalam kehadiran.
                </p>
            </div>
        )
    }

    return (
        <div className="space-y-4">
            <TooltipProvider>
                <div className="rounded-md border overflow-hidden">
                    {/*
                         * The table scrolls inside its own box (both axes) so the
                         * employee-name header can stay pinned to the top while
                         * scrolling through the dates.
                         */}
                    {/* --shell-top: the phone menu bar above the page, if any. */}
                    {/* Short enough that the totals row shows without scrolling the page. */}
                    <Table containerClassName="max-h-[max(20rem,calc(100dvh-var(--shell-top,0px)-16rem))] print:max-h-none">
                        <TableHeader>
                            <TableRow className="bg-muted hover:bg-muted">
                                <TableHead className="w-32 sticky top-0 left-0 bg-muted z-30 shadow-[inset_0_-1px_0_hsl(var(--border))]">
                                    Tanggal
                                </TableHead>
                                {filteredEmployees.map((employee) => (
                                    <TableHead
                                        key={employee.id}
                                        className="text-center min-w-[120px] sticky top-0 bg-muted z-20 shadow-[inset_0_-1px_0_hsl(var(--border))]"
                                    >
                                        {employee.name}
                                    </TableHead>
                                ))}
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {monthDates.map((date: string) => (
                                <TableRow
                                    key={date}
                                    className={cn(
                                        date === todayDate && "bg-sidebar",
                                    )}
                                >
                                    <TableCell
                                        aria-current={
                                            date === todayDate
                                                ? "date"
                                                : undefined
                                        }
                                        className={cn(
                                            "font-medium whitespace-nowrap sticky left-0 z-10",
                                            date === todayDate
                                                ? "bg-sidebar shadow-[inset_3px_0_0_hsl(var(--primary))]"
                                                : "bg-background",
                                        )}
                                    >
                                        {format(
                                            parseISO(date),
                                            "EEE, dd MMM yyyy",
                                            { locale: id },
                                        )}
                                        {date === todayDate && (
                                            <span className="ml-2 rounded-full bg-primary px-2 py-0.5 text-xs font-medium text-primary-foreground">
                                                Hari ini
                                            </span>
                                        )}
                                    </TableCell>
                                    {filteredEmployees.map((employee) => {
                                        const attendance = getAttendance(
                                            employee.id,
                                            date,
                                        )
                                        const isMutable =
                                            isDateMutable(date)

                                        return (
                                            <TableCell
                                                key={employee.id}
                                                className={cn(
                                                    "text-center transition-colors border-l",
                                                    isMutable
                                                        ? "cursor-pointer hover:bg-muted/50 hover:shadow-sm focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
                                                        : "cursor-not-allowed opacity-50 bg-muted/20",
                                                )}
                                                onClick={() =>
                                                    handleCellClick(
                                                        employee.id,
                                                        date,
                                                    )
                                                }
                                                onKeyDown={(e) =>
                                                    handleKeyDown(
                                                        e,
                                                        employee.id,
                                                        date,
                                                    )
                                                }
                                                tabIndex={
                                                    isMutable ? 0 : -1
                                                }
                                                role={
                                                    isMutable
                                                        ? "button"
                                                        : undefined
                                                }
                                                aria-label={
                                                    isMutable
                                                        ? `Edit kehadiran ${employee.name} pada ${format(parseISO(date), "dd MMM yyyy", { locale: id })}`
                                                        : undefined
                                                }
                                            >
                                                <Tooltip>
                                                    <TooltipTrigger asChild>
                                                        <div className="w-full h-full">
                                                            {attendance ? (
                                                                <div
                                                                    className={cn(
                                                                        "space-y-1 rounded-md px-1 py-0.5",
                                                                        payableTypeStyle(
                                                                            attendance
                                                                                .type
                                                                                .payableType,
                                                                        ),
                                                                    )}
                                                                >
                                                                    <div className="text-sm font-medium">
                                                                        {
                                                                            attendance
                                                                                .type
                                                                                .name
                                                                        }
                                                                    </div>
                                                                    {attendance.overtimeHours >
                                                                            0 && (
                                                                        <div className="text-xs text-muted-foreground">
                                                                            +
                                                                            {
                                                                                attendance.overtimeHours
                                                                            }{" "}
                                                                            jam
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            ) : (
                                                                <div className="text-sm text-muted-foreground">
                                                                    -
                                                                </div>
                                                            )}
                                                        </div>
                                                    </TooltipTrigger>
                                                    <TooltipContent>
                                                        <div className="text-center">
                                                            <div className="font-medium">
                                                                {
                                                                    employee.name
                                                                }
                                                            </div>
                                                            <div className="text-sm opacity-90">
                                                                {format(
                                                                    parseISO(
                                                                        date,
                                                                    ),
                                                                    "dd MMMM yyyy",
                                                                    {
                                                                        locale: id,
                                                                    },
                                                                )}
                                                            </div>
                                                            {attendance && (
                                                                <div className="text-sm opacity-75 mt-1">
                                                                    {
                                                                        attendance
                                                                            .type
                                                                            .name
                                                                    }
                                                                    {attendance.overtimeHours >
                                                                            0 &&
                                                                            ` • +${attendance.overtimeHours} jam`}
                                                                </div>
                                                            )}
                                                        </div>
                                                    </TooltipContent>
                                                </Tooltip>
                                            </TableCell>
                                        )
                                    })}
                                </TableRow>
                            ))}
                        </TableBody>
                        {/* Pinned to the bottom, so the totals stay in view while scrolling. */}
                        <TableFooter className="sticky bottom-0 z-20 bg-muted shadow-[inset_0_1px_0_hsl(var(--border))]">
                            <TableRow className="bg-muted hover:bg-muted">
                                <TableCell className="font-medium sticky left-0 bg-muted z-30">
                                    Ringkasan Bulanan
                                </TableCell>
                                {filteredEmployees.map((employee) => {
                                    const summary = getEmployeeSummary(
                                        employee.id,
                                    )

                                    if (isLoading) {
                                        return (
                                            <TableCell
                                                key={employee.id}
                                                className="text-center text-sm"
                                            >
                                                <div className="animate-pulse bg-muted h-4 w-16 mx-auto rounded"></div>
                                            </TableCell>
                                        )
                                    }

                                    if (!summary) {
                                        return (
                                            <TableCell
                                                key={employee.id}
                                                className="text-center text-sm text-muted-foreground"
                                            >
                                                -
                                            </TableCell>
                                        )
                                    }

                                    // Format detailed benefits
                                    const benefitEntries = Object.entries(
                                        summary.daysByBenefit,
                                    )
                                        .filter((entry) => entry[1] > 0)
                                        .sort(([a], [b]) =>
                                            a < b ? -1 : 1,
                                        ) // Sort by benefit name

                                    return (
                                        <TableCell
                                            key={employee.id}
                                            className="text-center text-sm"
                                        >
                                            <div className="space-y-1">
                                                <div className="font-medium">
                                                    {summary.workingDays}{" "}
                                                    hari kerja
                                                </div>
                                                {benefitEntries.length >
                                                        0 && (
                                                    <div className="space-y-0.5">
                                                        {benefitEntries.map(
                                                            ([
                                                                benefit,
                                                                count,
                                                            ]) => (
                                                                <div
                                                                    key={
                                                                        benefit
                                                                    }
                                                                    className="text-xs text-link"
                                                                >
                                                                    {count}{" "}
                                                                    {
                                                                        benefit
                                                                    }
                                                                </div>
                                                            ),
                                                        )}
                                                    </div>
                                                )}
                                                {summary.overtimeHours >
                                                        0 && (
                                                    <div className="text-xs font-medium">
                                                        +
                                                        {
                                                            summary.overtimeHours
                                                        }{" "}
                                                        jam lembur
                                                    </div>
                                                )}
                                            </div>
                                        </TableCell>
                                    )
                                })}
                            </TableRow>
                        </TableFooter>
                    </Table>
                </div>
            </TooltipProvider>

            {selectedCell && (
                <AttendanceEditDialog
                    key={`${selectedCell.employeeID}-${selectedCell.date}`}
                    cellData={selectedCell}
                    attendanceTypes={attendanceTypes}
                    onSave={handleAttendanceUpdate}
                    onClose={() => setSelectedCell(null)}
                />
            )}
        </div>
    )
}

// Leave and days off are told apart by how they are paid, not by their name:
// attendance types are set by the admin.
function payableTypeStyle(payableType: PayableType): string {
    switch (payableType) {
        case PayableType.Benefit:
            return "bg-link/10 text-link"
        case PayableType.None:
            return "bg-muted text-muted-foreground"
        default:
            return ""
    }
}
