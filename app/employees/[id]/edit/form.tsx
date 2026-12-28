"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import * as z from "zod"
import { useRouter } from "next/navigation"
import { FormActions, FormSection } from "@/components/form-section"
import {
    Form,
    FormControl,
    FormDescription,
    FormField,
    FormItem,
    FormLabel,
    FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { RupiahInput } from "@/components/rupiah-input"
import { Employee, updateEmployee, VmedisNameTakenError } from "@/lib/api/employee"
import { VmedisAccounts } from "@/lib/api/ed-sales"
import { BankAccount, SalaryApiError } from "@/lib/api/salary"
import { toast } from "sonner"
import {
    BankAccountFields,
    bankAccountDefaults,
    bankAccountFields,
    refineBankAccount,
    saveBankAccount,
} from "../../bank-account-fields"
import { EmailField, emailFields } from "../../email-field"

const formSchema = z.object({
    name: z.string().min(2, {
        message: "Nama harus minimal 2 karakter.",
    }),
    shiftFee: z.number().positive({
        message: "Gaji per shift harus berupa angka positif.",
    }),
    showInAttendances: z.boolean(),
    isActive: z.boolean(),
    vmedisSalesmanName: z.string().max(200, { message: "Maksimal 200 karakter." }),
    vmedisCashierUsername: z.string().max(200, { message: "Maksimal 200 karakter." }),
    ...emailFields,
    ...bankAccountFields,
}).superRefine(refineBankAccount)

interface EditEmployeeFormProps {
    employee: Employee
    // The employee's bank account for salary transfers, null when none.
    bankAccount: BankAccount | null
    // Names in recent sales, suggested for the Vmedis fields.
    vmedisAccounts: VmedisAccounts
}

export function EditEmployeeForm({ employee, bankAccount, vmedisAccounts }: EditEmployeeFormProps) {
    const router = useRouter()
    const form = useForm<z.infer<typeof formSchema>>({
        resolver: zodResolver(formSchema),
        defaultValues: {
            name: employee.name,
            shiftFee: employee.shiftFee,
            showInAttendances: employee.showInAttendances,
            isActive: employee.isActive,
            vmedisSalesmanName: employee.vmedisSalesmanName ?? "",
            vmedisCashierUsername: employee.vmedisCashierUsername ?? "",
            email: employee.email ?? "",
            ...bankAccountDefaults(bankAccount),
        },
    })

    async function onSubmit(values: z.infer<typeof formSchema>) {
        try {
            await updateEmployee(employee.id, {
                name: values.name,
                shiftFee: values.shiftFee,
                showInAttendances: values.showInAttendances,
                isActive: values.isActive,
                email: values.email,
                vmedisSalesmanName: values.vmedisSalesmanName.trim(),
                vmedisCashierUsername: values.vmedisCashierUsername.trim(),
            })
        } catch (error) {
            if (error instanceof VmedisNameTakenError) {
                const message = "Nama sudah dipakai karyawan lain."
                form.setError("vmedisSalesmanName", { message })
                form.setError("vmedisCashierUsername", { message })
                toast.error("Gagal memperbarui data karyawan", { description: error.message })
                return
            }
            toast.error("Gagal memperbarui data karyawan")
            console.error(error)
            return
        }

        try {
            await saveBankAccount(employee.id, values, bankAccount !== null)
        } catch (error) {
            console.error(error)
            toast.error("Data karyawan tersimpan, tapi rekening bank gagal disimpan", {
                description: error instanceof SalaryApiError ? error.message : "Server tidak dapat dihubungi. Silakan coba lagi.",
            })
            return
        }

        toast.success("Data karyawan berhasil diperbarui")
        router.push("/employees")
        router.refresh()
    }

    return (
        <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
                <FormSection title="Data karyawan" description="Nama, gaji per shift dan email.">
                    <FormField
                        control={form.control}
                        name="name"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>Nama</FormLabel>
                                <FormControl>
                                    <Input placeholder="Masukkan nama" {...field} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                    <FormField
                        control={form.control}
                        name="shiftFee"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>Gaji per Shift</FormLabel>
                                <FormControl>
                                    <RupiahInput
                                        value={field.value}
                                        onChange={field.onChange}
                                        onFocus={(e) => e.currentTarget.select()}
                                    />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                    <EmailField />
                </FormSection>
                <FormSection title="Status" description="Di mana karyawan ini muncul.">
                    <FormField
                        control={form.control}
                        name="isActive"
                        render={({ field }) => (
                            <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4">
                                <div className="space-y-0.5">
                                    <FormLabel className="text-base">
                                        Aktif
                                    </FormLabel>
                                    <FormDescription>
                                        Nonaktifkan jika karyawan ini sudah tidak
                                        bekerja lagi. Karyawan nonaktif hanya bisa
                                        dilihat di Kehadiran.
                                    </FormDescription>
                                </div>
                                <FormControl>
                                    <Switch
                                        checked={field.value}
                                        onCheckedChange={field.onChange}
                                    />
                                </FormControl>
                            </FormItem>
                        )}
                    />
                    <FormField
                        control={form.control}
                        name="showInAttendances"
                        render={({ field }) => (
                            <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4">
                                <div className="space-y-0.5">
                                    <FormLabel className="text-base">
                                        Tampilkan di Kehadiran
                                    </FormLabel>
                                    <FormDescription>
                                        Aktifkan jika karyawan ini muncul di
                                        halaman kehadiran.
                                    </FormDescription>
                                </div>
                                <FormControl>
                                    <Switch
                                        checked={field.value}
                                        onCheckedChange={field.onChange}
                                    />
                                </FormControl>
                            </FormItem>
                        )}
                    />
                </FormSection>
                <FormSection
                    title="Akun Vmedis"
                    description="Untuk Penjualan Barang ED: bonus penjualan diberikan ke karyawan yang namanya tercatat sebagai Sales (atau Kasir bila Sales kosong) di Vmedis."
                >
                    <FormField
                        control={form.control}
                        name="vmedisSalesmanName"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>Nama Sales di Vmedis</FormLabel>
                                <FormControl>
                                    <Input placeholder="Kosongkan bila tidak ada" autoComplete="off" list="vmedis-salesmen" {...field} />
                                </FormControl>
                                <datalist id="vmedis-salesmen">
                                    {vmedisAccounts.salesmen.map((name) => (
                                        <option key={name} value={name} />
                                    ))}
                                </datalist>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                    <FormField
                        control={form.control}
                        name="vmedisCashierUsername"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>Username Kasir di Vmedis</FormLabel>
                                <FormControl>
                                    <Input placeholder="Kosongkan bila tidak ada" autoComplete="off" list="vmedis-cashiers" {...field} />
                                </FormControl>
                                <datalist id="vmedis-cashiers">
                                    {vmedisAccounts.cashiers.map((name) => (
                                        <option key={name} value={name} />
                                    ))}
                                </datalist>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                </FormSection>
                <BankAccountFields />
                <FormActions
                    cancelHref="/employees"
                    saveLabel="Simpan perubahan"
                    submitting={form.formState.isSubmitting}
                />
            </form>
        </Form>
    )
}
