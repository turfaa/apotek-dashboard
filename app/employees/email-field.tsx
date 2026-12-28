"use client"

import { useFormContext } from "react-hook-form"
import * as z from "zod"
import {
    FormControl,
    FormDescription,
    FormField,
    FormItem,
    FormLabel,
    FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"

// "Email" on the employee forms: the address OCBC notifies of the salary
// transfer. Optional.

export interface EmailFormValues {
    email: string
}

export const emailFields = {
    // The same check as HRIS's, which is what the transfer file can hold.
    email: z
        .string()
        .trim()
        .max(100, { message: "Maksimal 100 karakter." })
        .refine((email) => email === "" || /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(email), {
            message: "Alamat email tidak valid.",
        }),
}

export function EmailField(): React.ReactElement {
    const form = useFormContext<EmailFormValues>()

    return (
        <FormField
            control={form.control}
            name="email"
            render={({ field }) => (
                <FormItem>
                    <FormLabel>Email (opsional)</FormLabel>
                    <FormControl>
                        <Input inputMode="email" autoCapitalize="none" autoComplete="off" placeholder="nama@contoh.com" {...field} />
                    </FormControl>
                    <FormDescription>
                        OCBC mengirim notifikasi transfer gaji ke alamat ini. Kosongkan jika tidak perlu.
                    </FormDescription>
                    <FormMessage />
                </FormItem>
            )}
        />
    )
}
