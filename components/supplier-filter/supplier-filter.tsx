"use client"

import { useId, useState } from "react"
import { CaretSortIcon, CheckIcon } from "@radix-ui/react-icons"
import { Button } from "@/components/ui/button"
import {
    Command,
    CommandEmpty,
    CommandGroup,
    CommandInput,
    CommandItem,
    CommandList,
} from "@/components/ui/command"
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@/components/ui/popover"
import { cn } from "@/lib/utils"

export interface SupplierCount {
    // The value the filter is set to.
    value: string
    // What the filter shows.
    label: string
    // How many items this supplier has.
    count: number
}

export interface SupplierFilterProps {
    suppliers: SupplierCount[]
    // Every item, whatever its supplier.
    total: number
    // The chosen supplier's value, or null for every supplier.
    value: string | null
    onChange: (value: string | null) => void
    className?: string
}

// Up to this many suppliers are shown as buttons; more get a searchable list.
export const SUPPLIER_BUTTON_LIMIT = 6

export function SupplierFilter(props: SupplierFilterProps): React.ReactElement {
    return props.suppliers.length > SUPPLIER_BUTTON_LIMIT ? (
        <SupplierCombobox {...props} />
    ) : (
        <SupplierButtons {...props} />
    )
}

function SupplierButtons({
    suppliers,
    total,
    value,
    onChange,
    className,
}: SupplierFilterProps): React.ReactElement {
    const options = [
        { value: null, label: "Semua supplier", count: total },
        ...suppliers,
    ]

    return (
        <div
            role="group"
            aria-label="Supplier"
            className={cn("flex flex-wrap gap-2", className)}
        >
            {options.map((option) => {
                const selected = option.value === value
                return (
                    <Button
                        key={option.value ?? ""}
                        type="button"
                        size="sm"
                        variant={selected ? "default" : "outline"}
                        aria-pressed={selected}
                        className="max-w-full"
                        onClick={() => onChange(option.value)}
                    >
                        <span className="truncate">{option.label}</span>
                        <span
                            className={cn(
                                "tabular-nums",
                                selected
                                    ? "text-primary-foreground/80"
                                    : "text-muted-foreground",
                            )}
                        >
                            {option.count}
                        </span>
                    </Button>
                )
            })}
        </div>
    )
}

function SupplierCombobox({
    suppliers,
    total,
    value,
    onChange,
    className,
}: SupplierFilterProps): React.ReactElement {
    const [open, setOpen] = useState(false)
    const listId = useId()
    const chosen = suppliers.find((s) => s.value === value)

    const pick = (next: string | null) => {
        onChange(next)
        setOpen(false)
    }

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <Button
                    variant="outline"
                    role="combobox"
                    aria-label="Supplier"
                    aria-expanded={open}
                    aria-controls={open ? listId : undefined}
                    className={cn("w-full justify-between md:w-72", className)}
                >
                    <span className="truncate">
                        {chosen
                            ? `${chosen.label} (${chosen.count})`
                            : `Semua supplier (${total})`}
                    </span>
                    <CaretSortIcon className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>
            </PopoverTrigger>
            <PopoverContent id={listId} className="w-72 p-0" align="start">
                <Command>
                    <CommandInput placeholder="Cari supplier..." />
                    <CommandList>
                        <CommandEmpty>Supplier tidak ditemukan.</CommandEmpty>
                        <CommandGroup>
                            <Option
                                label="Semua supplier"
                                count={total}
                                selected={value === null}
                                onSelect={() => pick(null)}
                            />
                            {suppliers.map((s) => (
                                <Option
                                    key={s.value}
                                    label={s.label}
                                    count={s.count}
                                    selected={s.value === value}
                                    onSelect={() => pick(s.value)}
                                />
                            ))}
                        </CommandGroup>
                    </CommandList>
                </Command>
            </PopoverContent>
        </Popover>
    )
}

function Option({
    label,
    count,
    selected,
    onSelect,
}: {
    label: string
    count: number
    selected: boolean
    onSelect: () => void
}): React.ReactElement {
    return (
        <CommandItem value={label} onSelect={onSelect}>
            <CheckIcon
                className={cn(
                    "mr-2 h-4 w-4",
                    selected ? "opacity-100" : "opacity-0",
                )}
            />
            <span className="flex-1 truncate">{label}</span>
            <span className="ml-2 tabular-nums text-muted-foreground">
                {count}
            </span>
        </CommandItem>
    )
}
