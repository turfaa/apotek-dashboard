"use client"

import { Loader2, Plus, Printer, X } from "lucide-react"
import { useRouter } from "next/navigation"
import { use, useRef, useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
    Sheet,
    SheetClose,
    SheetContent,
    SheetTitle,
} from "@/components/ui/sheet"
import { Employee } from "@/lib/api/employee"
import { createWorkLog, WorkType } from "@/lib/api/work"
import { cn } from "@/lib/utils"
import {
    emptyWorkLogDraft,
    missingInDraft,
    resultsOf,
    WorkLogDraft,
} from "@/lib/work-logs"

export interface AddWorkLogProps {
    employeesPromise: Promise<Employee[]>
    workTypesPromise: Promise<WorkType[]>
}

const printURL = (id: number) => `/api/work-logs/${id}/for-patient`

// Tambah laporan (FR-31): the button (in the header, or fixed at the bottom
// of the screen on phones) and the form in a side panel.
export function AddWorkLog({
    employeesPromise,
    workTypesPromise,
}: AddWorkLogProps): React.ReactElement {
    const employees = use(employeesPromise).filter((e) => e.isActive)
    const workTypes = use(workTypesPromise)
    const router = useRouter()

    const [open, setOpen] = useState(false)
    const [draft, setDraft] = useState<WorkLogDraft>(emptyWorkLogDraft)
    const [saving, setSaving] = useState<"save" | "print" | null>(null)
    const [failed, setFailed] = useState(false)
    // Set at once, unlike state, so a double click can't save twice.
    const busy = useRef(false)
    const opener = useRef<HTMLButtonElement>(null)

    const missing = missingInDraft(draft)

    const change = (update: Partial<WorkLogDraft>) => {
        setFailed(false)
        setDraft((d) => ({ ...d, ...update }))
    }

    const close = () => {
        if (busy.current) return
        setOpen(false)
        setFailed(false)
        // Nobody is preselected the next time: entries count towards pay.
        setDraft(emptyWorkLogDraft)
    }

    const save = async (print: boolean) => {
        if (busy.current || missing !== null || draft.employeeID === null) return
        busy.current = true
        setSaving(print ? "print" : "save")
        setFailed(false)

        // Opened during the click: browsers block a tab opened after the save.
        const tab = print ? window.open("", "_blank") : null
        if (tab) {
            tab.document.title = "Menyimpan…"
            tab.document.body.textContent = "Menyimpan laporan…"
        }

        try {
            const { id } = await createWorkLog({
                employeeID: draft.employeeID,
                patientName: draft.patientName.trim(),
                units: workTypes
                    .filter((t) => draft.ticked.includes(t.id))
                    .flatMap((t) =>
                        resultsOf(draft, t.id).map((result) => ({
                            workTypeID: t.id,
                            workOutcome: result.trim(),
                        })),
                    ),
            })
            if (tab) {
                tab.location.href = printURL(id)
            }
            toast.success(
                "Laporan pekerjaan berhasil ditambahkan",
                print && !tab
                    ? {
                        description: "Halaman cetak diblokir oleh browser.",
                        action: {
                            label: "Buka cetak",
                            onClick: () => window.open(printURL(id), "_blank"),
                        },
                        duration: 15000,
                    }
                    : undefined,
            )
            busy.current = false
            close()
            router.refresh()
        } catch (error) {
            console.error("Failed to save the work log:", error)
            tab?.close()
            setFailed(true)
        } finally {
            busy.current = false
            setSaving(null)
        }
    }

    const openButton = (className: string) => (
        <Button
            className={className}
            onClick={(e) => {
                opener.current = e.currentTarget
                setOpen(true)
            }}
        >
            <Plus aria-hidden />
            Tambah laporan
        </Button>
    )

    return (
        <>
            {openButton("hidden md:inline-flex")}
            <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-background px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 md:hidden print:hidden">
                {openButton("h-12 w-full text-base")}
            </div>

            <Sheet open={open} onOpenChange={(next) => !next && close()}>
                <SheetContent
                    hideClose
                    aria-describedby={undefined}
                    className="flex w-full flex-col gap-0 p-0 sm:max-w-none md:w-[520px]"
                    // A stray click outside must not throw away a filled form.
                    onInteractOutside={(e) => {
                        if (draft !== emptyWorkLogDraft) e.preventDefault()
                    }}
                    onCloseAutoFocus={(e) => {
                        e.preventDefault()
                        opener.current?.focus()
                    }}
                >
                    <div className="flex shrink-0 items-center justify-between py-3 pl-4 pr-2 md:pl-7 md:pr-5 md:pt-5">
                        <SheetTitle className="text-xl">Tambah laporan</SheetTitle>
                        <SheetClose asChild>
                            <Button variant="ghost" size="icon" className="size-11" aria-label="Tutup">
                                <X aria-hidden />
                            </Button>
                        </SheetClose>
                    </div>

                    <form
                        className="flex min-h-0 flex-1 flex-col"
                        onSubmit={(e) => {
                            e.preventDefault()
                            void save(false)
                        }}
                    >
                        <fieldset
                            disabled={saving !== null}
                            className="flex min-h-0 min-w-0 flex-1 flex-col gap-6 overflow-y-auto px-4 pb-6 pt-1 md:px-7"
                        >
                            <EmployeeButtons
                                employees={employees}
                                value={draft.employeeID}
                                onChange={(employeeID) => change({ employeeID })}
                            />

                            <div className="flex flex-col gap-2.5">
                                <Label htmlFor="work-log-patient" className="text-[15px] font-semibold">
                                    Nama pasien
                                </Label>
                                <Input
                                    id="work-log-patient"
                                    autoComplete="off"
                                    placeholder="Nama pasien"
                                    className="h-12 text-base md:h-11"
                                    value={draft.patientName}
                                    onChange={(e) => change({ patientName: e.target.value })}
                                />
                            </div>

                            <div role="group" aria-labelledby="work-log-works" className="flex flex-col gap-2">
                                <span id="work-log-works" className="mb-0.5 text-[15px] font-semibold">
                                    Apa yang dikerjakan?
                                </span>
                                {workTypes.map((type) => (
                                    <WorkTypeField
                                        key={type.id}
                                        type={type}
                                        ticked={draft.ticked.includes(type.id)}
                                        results={resultsOf(draft, type.id)}
                                        onTick={(on) =>
                                            change({
                                                ticked: on
                                                    ? [...draft.ticked, type.id]
                                                    : draft.ticked.filter((id) => id !== type.id),
                                            })
                                        }
                                        onResults={(results) =>
                                            change({ results: { ...draft.results, [type.id]: results } })
                                        }
                                    />
                                ))}
                            </div>
                        </fieldset>

                        <div className="flex shrink-0 flex-col gap-2 border-t px-4 pb-[max(0.875rem,env(safe-area-inset-bottom))] pt-2.5 md:px-7">
                            <p
                                role="status"
                                className={cn(
                                    "min-h-5 text-sm",
                                    failed ? "text-destructive" : "text-muted-foreground",
                                )}
                            >
                                {failed
                                    ? "Gagal menyimpan. Isian masih ada; coba lagi."
                                    : saving
                                        ? "Menyimpan…"
                                        : missing}
                            </p>
                            <div className="flex gap-2">
                                <Button
                                    type="button"
                                    variant="outline"
                                    className="h-12 px-3 md:mr-auto md:h-10 md:px-4"
                                    disabled={saving !== null}
                                    onClick={close}
                                >
                                    Batal
                                </Button>
                                <Button
                                    type="submit"
                                    variant="outline"
                                    className="h-12 flex-1 px-3 md:h-10 md:flex-none md:px-4"
                                    disabled={missing !== null || saving !== null}
                                >
                                    {saving === "save" && <Loader2 className="animate-spin" aria-hidden />}
                                    Simpan
                                </Button>
                                <Button
                                    type="button"
                                    className="h-12 flex-[1.5] px-3 md:h-10 md:flex-none md:px-4"
                                    disabled={missing !== null || saving !== null}
                                    onClick={() => void save(true)}
                                >
                                    {saving === "print" ? (
                                        <Loader2 className="animate-spin" aria-hidden />
                                    ) : (
                                        <Printer aria-hidden />
                                    )}
                                    Simpan & cetak
                                </Button>
                            </div>
                        </div>
                    </form>
                </SheetContent>
            </Sheet>
        </>
    )
}

export function AddWorkLogFallback(): React.ReactElement {
    return (
        <Button disabled className="hidden md:inline-flex">
            <Plus aria-hidden />
            Tambah laporan
        </Button>
    )
}

function EmployeeButtons({
    employees,
    value,
    onChange,
}: {
    employees: Employee[]
    value: number | null
    onChange: (id: number) => void
}): React.ReactElement {
    return (
        <div role="group" aria-labelledby="work-log-employee" className="flex flex-col gap-2.5">
            <span id="work-log-employee" className="text-[15px] font-semibold">
                Siapa yang mengerjakan?
            </span>
            <div className="grid grid-cols-2 gap-2">
                {employees.map(({ id, name }) => {
                    const on = id === value
                    return (
                        <button
                            key={id}
                            type="button"
                            aria-pressed={on}
                            onClick={() => onChange(id)}
                            className={cn(
                                "min-h-12 rounded-xl border px-3 py-1.5 text-left text-sm font-medium leading-tight transition-colors [overflow-wrap:anywhere] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 md:min-h-11",
                                on
                                    ? "border-primary bg-primary text-primary-foreground"
                                    : "hover:bg-muted",
                            )}
                        >
                            {name}
                        </button>
                    )
                })}
            </div>
        </div>
    )
}

// A kind of work: a tick box, then one result field per time it was done.
function WorkTypeField({
    type,
    ticked,
    results,
    onTick,
    onResults,
}: {
    type: WorkType
    ticked: boolean
    results: string[]
    onTick: (ticked: boolean) => void
    onResults: (results: string[]) => void
}): React.ReactElement {
    const id = `work-log-type-${type.id}`
    const addID = `${id}-add`
    const many = results.length > 1

    return (
        <div className={cn("rounded-xl border px-3.5", ticked && "border-primary bg-muted/50")}>
            <label
                htmlFor={id}
                className="flex min-h-[52px] cursor-pointer items-center gap-3 text-sm font-medium md:min-h-12"
            >
                <Checkbox
                    id={id}
                    className="size-5"
                    checked={ticked}
                    onCheckedChange={(next) => onTick(next === true)}
                />
                <span className="min-w-0 [overflow-wrap:anywhere]">{type.name}</span>
            </label>

            {ticked && (
                <div className="flex flex-col gap-2 pb-1 pl-8">
                    {results.map((result, i) => (
                        <div key={i} className="flex items-center gap-2">
                            <Input
                                // Ticking or adding goes straight to typing.
                                autoFocus
                                autoComplete="off"
                                aria-label={`Hasil ${type.name}${many ? ` ke-${i + 1}` : ""}`}
                                placeholder="Hasil"
                                className="h-12 min-w-0 flex-1 bg-background text-base md:h-11"
                                value={result}
                                onChange={(e) => onResults(results.map((r, n) => (n === i ? e.target.value : r)))}
                            />
                            {type.outcomeUnit && (
                                <span className="max-w-[40%] text-sm text-muted-foreground">{type.outcomeUnit}</span>
                            )}
                            {many && (
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    className="-mr-2.5 size-11 text-muted-foreground"
                                    aria-label={`Hapus ${type.name} ke-${i + 1}`}
                                    onClick={() => {
                                        onResults(results.filter((_, n) => n !== i))
                                        document.getElementById(addID)?.focus()
                                    }}
                                >
                                    <X aria-hidden />
                                </Button>
                            )}
                        </div>
                    ))}
                    <Button
                        id={addID}
                        type="button"
                        variant="link"
                        className="h-11 max-w-full justify-start self-start whitespace-normal px-0 text-left text-link"
                        onClick={() => onResults([...results, ""])}
                    >
                        <Plus aria-hidden />
                        Tambah {type.name} lagi
                    </Button>
                </div>
            )}
        </div>
    )
}
