"use client"

import { EmptyState } from "@/components/empty-state"

import { use, useState } from "react"
import MonthPicker from "@/components/month-picker"
import { EmployeePicker } from "@/components/employee-picker"
import { Employee } from "@/lib/api/employee"
import { 
    SalaryAdditionalComponent,
    SalaryApiError,
    SalaryStaticComponent,
    deleteSalaryAdditionalComponent
} from "@/lib/api/salary"
import { useSalaryAdditionalComponents } from "@/lib/api/hooks"
import { Session } from "next-auth"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { HandCoins, Plus, Users } from "lucide-react"
import { format } from "date-fns"
import { id } from "date-fns/locale"
import { SalaryComponentsTable } from "../components/salary-components-table"
import { AddComponentDialog } from "../components/add-component-dialog"
import { BulkAddComponentDialog } from "../components/bulk-add-component-dialog"
import { DeleteConfirmDialog, deleteAdditionalComponentDescription } from "../components/delete-confirm-dialog"
import { useSalaryMutations } from "../hooks"
import Link from "next/link"
import { toast } from "sonner"

interface AdditionalComponentsPageClientProps {
    employeesPromise: Promise<Employee[]>
    sessionPromise: Promise<Session | null>
    searchParamsPromise: Promise<{
        employeeID?: string
        month: string
    }>
}

export function AdditionalComponentsPageClient({
    employeesPromise,
    sessionPromise,
    searchParamsPromise,
}: AdditionalComponentsPageClientProps): React.ReactElement {
    const employees = use(employeesPromise)
    const session = use(sessionPromise)
    const searchParams = use(searchParamsPromise)

    const [showAddDialog, setShowAddDialog] = useState(false)
    const [showBulkAddDialog, setShowBulkAddDialog] = useState(false)
    const [showDeleteDialog, setShowDeleteDialog] = useState(false)
    const [componentToDelete, setComponentToDelete] = useState<SalaryAdditionalComponent | null>(null)

    const selectedEmployee = searchParams.employeeID
        ? employees.find((emp) => emp.id.toString() === searchParams.employeeID)
        : null

    // Parse month for display
    const monthDate = new Date(searchParams.month + "-01")
    const monthDisplay = format(monthDate, "MMMM yyyy", { locale: id })

    const {
        data: additionalComponents = [],
        isLoading: loading,
        mutate: reloadAdditionalComponents,
    } = useSalaryAdditionalComponents(
        searchParams.employeeID ? parseInt(searchParams.employeeID) : undefined,
        searchParams.month,
        session,
    )

    const { handleAddAdditionalComponent, handleBulkAddAdditionalComponent } = useSalaryMutations({
        employeeID: searchParams.employeeID,
        month: searchParams.month,
        session,
        onSuccess: async () => {
            await reloadAdditionalComponents()
        },
    })

    const handleAddComponent = async (description: string, amount: number, multiplier: number) => {
        await handleAddAdditionalComponent(description, amount, multiplier)
        setShowAddDialog(false)
    }

    const handleBulkAddComponent = async (
        employeeIDs: number[],
        description: string,
        amount: number,
        multiplier: number
    ) => {
        await handleBulkAddAdditionalComponent(employeeIDs, description, amount, multiplier)
        setShowBulkAddDialog(false)
    }

    const handleDeleteComponent = async () => {
        if (!componentToDelete || !searchParams.employeeID || !searchParams.month || !session) return

        try {
            await deleteSalaryAdditionalComponent(
                parseInt(searchParams.employeeID),
                searchParams.month,
                componentToDelete.id,
            )
            await reloadAdditionalComponents() // Reload the list
            setShowDeleteDialog(false)
            setComponentToDelete(null)
        } catch (error) {
            console.error("Failed to delete additional component:", error)
            toast.error("Gagal menghapus komponen gaji tambahan", {
                description: error instanceof SalaryApiError ? error.message : undefined,
            })
        }
    }

    const openDeleteDialog = (component: SalaryStaticComponent | SalaryAdditionalComponent) => {
        setComponentToDelete(component as SalaryAdditionalComponent)
        setShowDeleteDialog(true)
    }

    return (
        <div className="space-y-6">
            <div className="flex flex-col flex-wrap gap-4 sm:flex-row sm:items-end">
                <div className="flex-1">
                    <label className="text-sm font-medium mb-2 block">
                        Bulan
                    </label>
                    <MonthPicker />
                </div>
                <div className="flex-1">
                    <label className="text-sm font-medium mb-2 block">
                        Karyawan
                    </label>
                    <EmployeePicker employees={employees} />
                </div>
                <Button variant="outline" asChild>
                    <Link href={`/salary/kasbon?month=${searchParams.month}`}>
                        <HandCoins className="h-4 w-4 mr-2" aria-hidden />
                        Ambil dari Kasbon
                    </Link>
                </Button>
                <Button variant="outline" onClick={() => setShowBulkAddDialog(true)}>
                    <Users className="h-4 w-4 mr-2" />
                    Tambah Massal
                </Button>
            </div>

            {selectedEmployee && searchParams.month && (
                <Card>
                    <CardHeader>
                        <div className="flex justify-between items-center">
                            <CardTitle>
                                Komponen Gaji Tambahan - {selectedEmployee.name} - {monthDisplay}
                            </CardTitle>
                            <Button onClick={() => setShowAddDialog(true)}>
                                <Plus className="h-4 w-4 mr-2" />
                                Tambah Komponen
                            </Button>
                        </div>
                    </CardHeader>
                    <CardContent>
                        {loading ? (
                            <div className="text-center text-muted-foreground py-8">
                                Memuat komponen gaji tambahan...
                            </div>
                        ) : (
                            <SalaryComponentsTable 
                                components={additionalComponents}
                                onDelete={openDeleteDialog}
                                emptyMessage="Belum ada komponen gaji tambahan untuk karyawan ini pada bulan ini"
                            />
                        )}
                    </CardContent>
                </Card>
            )}

            {!selectedEmployee && (
                <EmptyState
                    className="rounded-lg border"
                    title="Belum ada karyawan dipilih"
                    description="Pilih karyawan di atas untuk melihat komponen gaji tambahan."
                />
            )}

            <AddComponentDialog
                open={showAddDialog}
                onOpenChange={setShowAddDialog}
                onAdd={handleAddComponent}
                title="Tambah Komponen Gaji Tambahan"
                description="Tambahkan komponen gaji tambahan baru untuk karyawan ini pada bulan ini."
            />

            <DeleteConfirmDialog
                open={showDeleteDialog}
                onOpenChange={setShowDeleteDialog}
                component={componentToDelete}
                onConfirm={handleDeleteComponent}
                title="Hapus Komponen Gaji Tambahan"
                description={deleteAdditionalComponentDescription(componentToDelete)}
            />

            <BulkAddComponentDialog
                open={showBulkAddDialog}
                onOpenChange={setShowBulkAddDialog}
                onAdd={handleBulkAddComponent}
                employees={employees}
                title="Tambah Komponen Gaji Massal"
                description={`Tambahkan komponen gaji tambahan untuk beberapa karyawan sekaligus pada bulan ${monthDisplay}.`}
            />
        </div>
    )
}
