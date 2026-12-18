"use client"

import { Loader2, Pencil, Trash2 } from "lucide-react"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import { changeEDSaleRecipient, deleteEDSale, EDSale, EDSaleApiError } from "@/lib/api/ed-sales"
import { Employee } from "@/lib/api/employee"
import { monthLabel } from "@/lib/ed-sales"

const errorMessage = (error: unknown) =>
    error instanceof EDSaleApiError ? error.message : "Server tidak dapat dihubungi. Silakan coba lagi."

// Hapus (FR-7): a soft delete, refused once the salary month is snapshotted.
export function DeleteEDSaleDialog({ record }: { record: EDSale }): React.ReactElement {
    const [open, setOpen] = useState(false)
    const [busy, setBusy] = useState(false)
    const router = useRouter()

    const remove = async () => {
        setBusy(true)
        try {
            await deleteEDSale(record.id)
            toast.success("Penjualan ED dihapus")
            setOpen(false)
            router.refresh()
        } catch (error) {
            toast.error("Gagal menghapus penjualan ED", { description: errorMessage(error) })
        } finally {
            setBusy(false)
        }
    }

    return (
        <Dialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
            <DialogTrigger asChild>
                <Button
                    variant="ghost"
                    size="icon"
                    className="size-11 text-muted-foreground hover:text-destructive md:size-9"
                    aria-label={`Hapus ${record.drugName}`}
                    title="Hapus"
                >
                    <Trash2 className="size-4" aria-hidden />
                </Button>
            </DialogTrigger>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Hapus penjualan ED?</DialogTitle>
                    <DialogDescription>
                        {record.drugName} di faktur {record.invoiceNumber} tidak lagi dihitung untuk bonus{" "}
                        {record.employee.name}. Baris ini bisa dicatat lagi nanti.
                    </DialogDescription>
                </DialogHeader>
                <DialogFooter className="gap-2">
                    <Button variant="outline" onClick={() => setOpen(false)} disabled={busy}>
                        Batal
                    </Button>
                    <Button variant="destructive" onClick={() => void remove()} disabled={busy}>
                        {busy && <Loader2 className="animate-spin" aria-hidden />}
                        Hapus
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}

// Ubah penerima (FR-15, ADMIN only): the bonus goes to another employee, in
// their first salary month that isn't snapshotted yet.
export function ChangeRecipientDialog({
    record,
    employees,
}: {
    record: EDSale
    employees: Employee[]
}): React.ReactElement {
    const [open, setOpen] = useState(false)
    const [busy, setBusy] = useState(false)
    const [employeeId, setEmployeeId] = useState("")
    const router = useRouter()
    const options = employees.filter((e) => e.isActive && e.id !== record.employee.id)

    const save = async () => {
        if (!employeeId) return
        setBusy(true)
        try {
            const changed = await changeEDSaleRecipient(record.id, Number(employeeId))
            toast.success(`Penerima bonus diubah ke ${changed.employee.name}`, {
                description:
                    changed.salaryMonth !== record.salaryMonth
                        ? `Bonusnya masuk gaji ${monthLabel(changed.salaryMonth)}.`
                        : undefined,
            })
            setOpen(false)
            setEmployeeId("")
            router.refresh()
        } catch (error) {
            toast.error("Gagal mengubah penerima bonus", { description: errorMessage(error) })
        } finally {
            setBusy(false)
        }
    }

    const id = `recipient-${record.id}`
    return (
        <Dialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
            <DialogTrigger asChild>
                <Button
                    variant="ghost"
                    size="icon"
                    className="size-11 text-muted-foreground md:size-9"
                    aria-label={`Ubah penerima ${record.drugName}`}
                    title="Ubah penerima"
                >
                    <Pencil className="size-4" aria-hidden />
                </Button>
            </DialogTrigger>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Ubah penerima bonus</DialogTitle>
                    <DialogDescription>
                        {record.drugName} di faktur {record.invoiceNumber}. Sekarang: {record.employee.name}.
                    </DialogDescription>
                </DialogHeader>
                <div className="flex flex-col gap-2">
                    <Label htmlFor={id}>Penerima baru</Label>
                    <Select value={employeeId} onValueChange={setEmployeeId}>
                        <SelectTrigger id={id}>
                            <SelectValue placeholder="Pilih karyawan" />
                        </SelectTrigger>
                        <SelectContent>
                            {options.map((e) => (
                                <SelectItem key={e.id} value={String(e.id)}>
                                    {e.name}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                <DialogFooter className="gap-2">
                    <Button variant="outline" onClick={() => setOpen(false)} disabled={busy}>
                        Batal
                    </Button>
                    <Button onClick={() => void save()} disabled={busy || !employeeId}>
                        {busy && <Loader2 className="animate-spin" aria-hidden />}
                        Simpan
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
