import { SalaryStaticComponent, SalaryAdditionalComponent } from "@/lib/api/salary"
import { rupiah } from "@/lib/rupiah"
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Trash2 } from "lucide-react"

interface SalaryComponentsTableProps {
    components: (SalaryStaticComponent | SalaryAdditionalComponent)[]
    onDelete: (component: SalaryStaticComponent | SalaryAdditionalComponent) => void
    emptyMessage?: string
}

export function SalaryComponentsTable({ 
    components, 
    onDelete,
    emptyMessage = "Belum ada komponen gaji untuk karyawan ini"
}: SalaryComponentsTableProps): React.ReactElement {
    if (components.length === 0) {
        return (
            <div className="text-center text-muted-foreground py-8">
                {emptyMessage}
            </div>
        )
    }

    return (
        <Table>
            <TableHeader>
                <TableRow>
                    <TableHead>Deskripsi</TableHead>
                    <TableHead className="text-right">Jumlah</TableHead>
                    <TableHead className="text-right">Fee / -Penalti</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
            </TableHeader>
            <TableBody>
                {components.map((component) => (
                    <TableRow key={component.id}>
                        <TableCell className="font-medium">
                            <span className="inline-flex flex-wrap items-center gap-2">
                                {component.description}
                                {"fromEmployeeDebt" in component && component.fromEmployeeDebt && (
                                    <Badge variant="secondary">Dari Kasbon</Badge>
                                )}
                            </span>
                        </TableCell>
                        <TableCell className="text-right">
                            {component.multiplier.toLocaleString("id-ID")}
                        </TableCell>
                        <TableCell className="text-right">
                            {rupiah.format(component.amount)}
                        </TableCell>
                        <TableCell className="text-right font-medium">
                            {rupiah.format(component.total)}
                        </TableCell>
                        <TableCell className="text-right">
                            <Button
                                variant="ghost"
                                size="sm"
                                className="text-destructive hover:text-destructive"
                                onClick={() => onDelete(component)}
                                aria-label={`Hapus ${component.description}`}
                                title="Hapus"
                            >
                                <Trash2 className="h-4 w-4" />
                            </Button>
                        </TableCell>
                    </TableRow>
                ))}
            </TableBody>
        </Table>
    )
}
