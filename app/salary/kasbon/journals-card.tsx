"use client"

import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Employee } from "@/lib/api/employee"
import { EmployeeDebtJournal } from "@/lib/api/salary"
import { dayLabel, timeLabel } from "@/lib/ed-sales"
import { DebtChoice, DebtChooser, savedChoice } from "@/lib/employee-debts"
import { rupiah } from "@/lib/rupiah"
import { cn } from "@/lib/utils"

export interface JournalsCardProps {
    journals: EmployeeDebtJournal[]
    employees: Employee[]
    choose: DebtChooser
    disabled: boolean
    onChoose: (voucherNo: string, choice: DebtChoice) => void
}

export function JournalsCard({ journals, employees, choose, disabled, onChoose }: JournalsCardProps): React.ReactElement {
    const unmatched = journals.filter((j) => choose(j) === null).length
    const ignored = journals.filter((j) => choose(j) === "ignored").length

    return (
        <Card>
            <CardHeader>
                <CardTitle>1. Cocokkan jurnal dengan karyawan</CardTitle>
                <CardDescription>
                    Karyawan disarankan dari keterangan jurnal. Periksa, lalu ganti kalau salah.
                </CardDescription>
            </CardHeader>
            <CardContent>
                {journals.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Tidak ada jurnal yang perlu dicocokkan.</p>
                ) : (
                    <Table className="min-w-[52rem]">
                        <TableHeader>
                            <TableRow>
                                <TableHead>Tanggal</TableHead>
                                <TableHead>Keterangan</TableHead>
                                <TableHead>Petugas</TableHead>
                                <TableHead>Jenis</TableHead>
                                <TableHead className="text-right">Nominal</TableHead>
                                <TableHead className="w-60">Karyawan</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {journals.map((journal) => (
                                <TableRow key={journal.voucherNo}>
                                    <TableCell className="whitespace-nowrap">
                                        {dayLabel(journal.time)}
                                        <span className="block text-xs text-muted-foreground">{timeLabel(journal.time)}</span>
                                    </TableCell>
                                    <TableCell className="max-w-80 break-words">
                                        {journal.description || "Tanpa keterangan"}
                                        <span className="block text-xs text-muted-foreground">{journal.voucherNo}</span>
                                    </TableCell>
                                    <TableCell>{journal.username}</TableCell>
                                    <TableCell>
                                        {journal.kind === "payment" ? (
                                            <Badge variant="outline" className="border-transparent bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-200">
                                                Pembayaran
                                            </Badge>
                                        ) : (
                                            <Badge variant="secondary">Kasbon</Badge>
                                        )}
                                    </TableCell>
                                    <TableCell className="whitespace-nowrap text-right tabular-nums">
                                        {journal.kind === "payment" && "−"}
                                        {rupiah.format(journal.amount)}
                                    </TableCell>
                                    <TableCell>
                                        <EmployeeSelect
                                            journal={journal}
                                            employees={employees}
                                            choice={choose(journal)}
                                            disabled={disabled}
                                            onChoose={(choice) => onChoose(journal.voucherNo, choice)}
                                        />
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                )}
            </CardContent>
            {(unmatched > 0 || ignored > 0) && (
                <CardFooter className="flex-col items-start gap-1 text-sm">
                    {unmatched > 0 && (
                        <p className="text-destructive">
                            {unmatched} jurnal belum punya karyawan, jadi belum dihitung di bawah.
                        </p>
                    )}
                    {ignored > 0 && (
                        <p className="text-muted-foreground">{ignored} jurnal diabaikan, jadi tidak dihitung di bawah.</p>
                    )}
                </CardFooter>
            )}
        </Card>
    )
}

function EmployeeSelect({
    journal,
    employees,
    choice,
    disabled,
    onChoose,
}: {
    journal: EmployeeDebtJournal
    employees: Employee[]
    choice: DebtChoice
    disabled: boolean
    onChoose: (choice: DebtChoice) => void
}): React.ReactElement {
    // An inactive employee stays listed on the journals that are theirs.
    const options = employees.filter((e) => e.isActive || e.id === choice || e.id === journal.employeeID)
    // A suggestion that isn't saved yet.
    const isSuggestion = (id: number) => savedChoice(journal) === null && journal.suggestedEmployeeID === id

    return (
        <Select
            value={choice === null ? "" : String(choice)}
            onValueChange={(value) => onChoose(value === "ignored" ? "ignored" : Number(value))}
            disabled={disabled}
        >
            <SelectTrigger
                aria-label={`Karyawan untuk jurnal ${journal.voucherNo}`}
                aria-invalid={choice === null}
                className={cn(choice === null && "border-destructive")}
            >
                <SelectValue placeholder="Pilih karyawan…" />
            </SelectTrigger>
            <SelectContent>
                {options.map((e) => (
                    <SelectItem key={e.id} value={String(e.id)}>
                        {e.name}
                        {isSuggestion(e.id) && " (saran)"}
                    </SelectItem>
                ))}
                <SelectSeparator />
                <SelectItem value="ignored">Abaikan jurnal ini</SelectItem>
            </SelectContent>
        </Select>
    )
}
