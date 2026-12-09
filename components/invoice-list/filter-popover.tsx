"use client"

import React from "react"
import { CaretSortIcon, CheckIcon } from "@radix-ui/react-icons"
import { Filter } from "@/cui/types"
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

// Lists with more options than this get a search box.
const searchableFrom = 7

export interface FilterPopoverProps {
    filter: Filter
    selected: string[]
    onChange: (selected: string[]) => void
}

/** A multi-select filter: a button opening a checkbox list of its options. */
export function FilterPopover({
    filter,
    selected,
    onChange,
}: FilterPopoverProps): React.ReactElement {
    const toggle = (value: string) =>
        onChange(
            selected.includes(value)
                ? selected.filter((v) => v !== value)
                : [...selected, value],
        )

    return (
        <Popover>
            <PopoverTrigger asChild>
                <Button
                    variant="outline"
                    className="justify-between gap-2 bg-background"
                >
                    <span>
                        {filter.label}
                        {selected.length > 0 && (
                            <span className="ml-1.5 rounded bg-primary px-1.5 py-0.5 text-xs text-primary-foreground tabular-nums">
                                {selected.length}
                            </span>
                        )}
                    </span>
                    <CaretSortIcon className="h-4 w-4 opacity-50" />
                </Button>
            </PopoverTrigger>
            <PopoverContent className="w-72 p-0" align="start">
                <Command>
                    {filter.options.length >= searchableFrom && (
                        <CommandInput
                            placeholder={`Cari ${filter.label.toLowerCase()}…`}
                        />
                    )}
                    <CommandList>
                        <CommandEmpty>Tidak ada pilihan.</CommandEmpty>
                        <CommandGroup>
                            {filter.options.map((option) => {
                                const isSelected = selected.includes(
                                    option.value,
                                )
                                return (
                                    <CommandItem
                                        key={option.value}
                                        value={option.label}
                                        onSelect={() => toggle(option.value)}
                                    >
                                        <span
                                            aria-hidden="true"
                                            className={cn(
                                                "mr-2 flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border border-primary",
                                                isSelected
                                                    ? "bg-primary text-primary-foreground"
                                                    : "opacity-50",
                                            )}
                                        >
                                            {isSelected && (
                                                <CheckIcon className="h-3 w-3" />
                                            )}
                                        </span>
                                        <span className="truncate">
                                            {option.label}
                                        </span>
                                        {isSelected && (
                                            <span className="sr-only">
                                                {" "}
                                                (dipilih)
                                            </span>
                                        )}
                                    </CommandItem>
                                )
                            })}
                        </CommandGroup>
                    </CommandList>
                </Command>
            </PopoverContent>
        </Popover>
    )
}
