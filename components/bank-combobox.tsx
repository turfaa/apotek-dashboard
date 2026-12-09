"use client"

import { useId, useState } from "react"
import { Check, ChevronsUpDown } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
    Command,
    CommandEmpty,
    CommandGroup,
    CommandInput,
    CommandItem,
    CommandList,
} from "@/components/ui/command"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"

export interface BankOption {
    bic: string
    name: string
}

export interface BankComboboxProps {
    id?: string
    value: string
    onChange: (bic: string) => void
    // OCBC's BI-FAST participants; undefined while loading.
    participants: BankOption[] | undefined
    isLoading?: boolean
    error?: unknown
    disabled?: boolean
    "aria-invalid"?: boolean
}

// A searchable picker over OCBC's BI-FAST participant list, by name or BIC.
// Used for employees' salary accounts and suppliers' accounts.
export function BankCombobox({
    id,
    value,
    onChange,
    participants,
    isLoading,
    error,
    disabled,
    "aria-invalid": ariaInvalid,
}: BankComboboxProps): React.ReactElement {
    const [open, setOpen] = useState(false)
    const listId = useId()

    const selected = participants?.find((p) => p.bic === value)
    let label = "Pilih bank"
    if (selected) label = `${selected.name} (${selected.bic})`
    else if (value) label = `${value} (tidak ada di daftar BI-FAST OCBC)`
    else if (isLoading) label = "Memuat daftar bank..."

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <Button
                    id={id}
                    type="button"
                    variant="outline"
                    role="combobox"
                    aria-expanded={open}
                    aria-controls={open ? listId : undefined}
                    aria-invalid={ariaInvalid}
                    disabled={disabled || !participants}
                    className={cn(
                        "w-full justify-between font-normal",
                        !value && "text-muted-foreground",
                        ariaInvalid && "border-destructive",
                    )}
                >
                    <span className="truncate">{error ? "Gagal memuat daftar bank" : label}</span>
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>
            </PopoverTrigger>
            <PopoverContent id={listId} className="w-(--radix-popover-trigger-width) min-w-[280px] p-0" align="start">
                <Command>
                    <CommandInput placeholder="Cari nama bank atau BIC..." />
                    <CommandList>
                        <CommandEmpty>Bank tidak ditemukan.</CommandEmpty>
                        <CommandGroup className="max-h-[260px] overflow-y-auto">
                            {participants?.map((p) => (
                                <CommandItem
                                    key={p.bic}
                                    value={`${p.name} ${p.bic}`}
                                    onSelect={() => {
                                        onChange(p.bic)
                                        setOpen(false)
                                    }}
                                >
                                    <Check className={cn("mr-2 h-4 w-4", value === p.bic ? "opacity-100" : "opacity-0")} />
                                    <span className="flex-1">{p.name}</span>
                                    <span className="text-xs text-muted-foreground">{p.bic}</span>
                                </CommandItem>
                            ))}
                        </CommandGroup>
                    </CommandList>
                </Command>
            </PopoverContent>
        </Popover>
    )
}
