import { buildDateRangeQueryParams } from "@/lib/api/common"
import {
    FileFilters,
    getBankParticipants as getDebtPaymentBankParticipants,
    getDebts,
    getFile as getDebtPaymentFile,
    getSupplierBankAccount,
    listFileCreators as listDebtPaymentFileCreators,
    listFiles as listDebtPaymentFiles,
    listPayees as listDebtPaymentPayees,
    listSupplierBankAccounts,
    getPayeeChanges as getDebtPaymentPayeeChanges,
} from "@/lib/api/debt-payment"
import { DrugsResponse, getDrugs } from "@/lib/api/drug"
import {
    DrugsResponse as DrugsResponseV2,
    getDrugs as getDrugsV2,
} from "./drugv2"
import {
    ProcurementRecommendation,
    ProcurementRecommendationStatus,
    ProcurementRecommendationsResponse,
    dumpProcurementRecommendations,
    getProcurementRecommendationStatus,
    getProcurementRecommendations,
} from "@/lib/api/procurement-recommendation"
import {
    SalesStatisticsResponse,
    getSalesStatistics,
} from "@/lib/api/sale-statistics"
import { getLeaveConversions } from "@/lib/api/leave-conversions"
import {
    getSalary,
    getSalaryAdditionalComponents,
    getSalaryExtraInfos,
    getSalarySnapshots,
    getEmployeeDebts,
    getSalarySnapshotJournal,
    getSalarySnapshotJournals,
    getBIFASTPreview,
    getBIFASTParticipants,
    getBankAccount,
    getSalaryStaticComponents,
} from "@/lib/api/salary"
import {
    ShiftDumpStatus,
    dumpShifts,
    getShiftDumpStatus,
} from "@/lib/api/shift"
import {
    SupplierDumpStatus,
    SuppliersResponse,
    dumpSuppliers,
    getSupplierDumpStatus,
    getSuppliers,
} from "@/lib/api/supplier"
import {
    PurchaseOrderLetterDetail,
    PurchaseOrderLetterItemDetails,
    PurchaseOrderLetterOptions,
    getPurchaseOrderLetter,
    getPurchaseOrderLetterItemDetails,
    getPurchaseOrderLetterOptions,
} from "@/lib/api/purchase-order-letter"
import {
    TokenRefreshStatus,
    getTokenRefreshStatus,
    refreshTokens,
} from "@/lib/api/token"
import {
    ReadonlyURLSearchParams,
    useRouter,
    useSearchParams,
} from "next/navigation"
import { useEffect, useRef, useState } from "react"
import superjson from "superjson"
import useSWR from "swr"
import { Session } from "next-auth"
import { create } from "zustand"
import { StorageValue, devtools, persist } from "zustand/middleware"

export interface DrugsHook {
    data?: DrugsResponse
    isLoading: boolean
    error?: Error
}

export function useDrugs(): DrugsHook {
    const { data, error, isLoading } = useSWR("/v1/drugs", getDrugs)

    return { data, isLoading, error }
}

export interface DrugsV2Hook {
    data?: DrugsResponseV2
    isLoading: boolean
    error?: Error
}

export function useDrugsV2(): DrugsV2Hook {
    const { data, error, isLoading } = useSWR("/v2/drugs", () => getDrugsV2())

    return { data, isLoading, error }
}
export interface SalesStatisticsHook {
    data?: SalesStatisticsResponse
    isLoading: boolean
    error?: Error
    retry: () => void
}

export function useSalesStatistics(): SalesStatisticsHook {
    const searchParams: ReadonlyURLSearchParams = useSearchParams()
    const from = searchParams.get("from") ?? undefined
    const until = searchParams.get("until") ?? undefined

    const { data, error, isLoading, mutate } = useSWR(
        `/sales/statistics?${buildDateRangeQueryParams(from, until)}`,
        () => getSalesStatistics(from, until),
        { refreshInterval: 10 * 1000 },
    )

    return {
        data,
        isLoading,
        error,
        retry: () => void mutate(),
    }
}

export interface ProcurementRecommendationStatusHook {
    isGenerating: boolean
    isLoading: boolean
    error?: Error
    // Whether a generation request triggered from this client is in flight.
    isStarting: boolean
    generate: () => Promise<void>
}

export function useProcurementRecommendationStatus(): ProcurementRecommendationStatusHook {
    const { data, error, isLoading, mutate } = useSWR(
        "/v1/procurements/recommendations/status",
        getProcurementRecommendationStatus,
        {
            // Generation takes at most 10 minutes. Poll frequently while it is
            // running so the warning clears soon after the backend finishes,
            // and back off when idle.
            refreshInterval: (latest) =>
                latest?.status === ProcurementRecommendationStatus.Generating
                    ? 10 * 1000
                    : 60 * 1000,
        },
    )

    const [isStarting, setIsStarting] = useState(false)

    const generate = async (): Promise<void> => {
        setIsStarting(true)
        try {
            await dumpProcurementRecommendations()
            // Refresh the status so the UI reflects the in-progress generation.
            await mutate()
        } finally {
            setIsStarting(false)
        }
    }

    return {
        isGenerating:
            data?.status === ProcurementRecommendationStatus.Generating,
        isLoading,
        error,
        isStarting,
        generate,
    }
}

export interface ShiftDumpStatusHook {
    isDumping: boolean
    isLoading: boolean
    error?: Error
    // Whether a dump request triggered from this client is in flight.
    isStarting: boolean
    fetchLatest: () => Promise<void>
}

export function useShiftDumpStatus(): ShiftDumpStatusHook {
    const router = useRouter()
    const searchParams: ReadonlyURLSearchParams = useSearchParams()
    const from = searchParams.get("from") ?? undefined
    const until = searchParams.get("until") ?? undefined

    const { data, error, isLoading, mutate } = useSWR(
        "/v2/shifts/dump/status",
        getShiftDumpStatus,
        {
            // The dump usually finishes in a few seconds, so poll frequently
            // while it is running and back off when idle.
            refreshInterval: (latest) =>
                latest?.status === ShiftDumpStatus.Dumping
                    ? 2 * 1000
                    : 30 * 1000,
        },
    )

    const isDumping = data?.status === ShiftDumpStatus.Dumping

    // When a dump finishes, refresh the server-rendered table so the latest
    // shifts are shown without a manual page reload.
    const wasDumping = useRef(false)
    useEffect(() => {
        if (wasDumping.current && !isDumping) {
            router.refresh()
        }
        wasDumping.current = isDumping
    }, [isDumping, router])

    const [isStarting, setIsStarting] = useState(false)

    const fetchLatest = async (): Promise<void> => {
        setIsStarting(true)
        try {
            await dumpShifts(from, until)
            // Refresh the status so the UI reflects the in-progress dump.
            await mutate()
        } finally {
            setIsStarting(false)
        }
    }

    return {
        isDumping,
        isLoading,
        error,
        isStarting,
        fetchLatest,
    }
}

export interface SupplierDumpStatusHook {
    isDumping: boolean
    isLoading: boolean
    error?: Error
    // Whether a sync request triggered from this client is in flight.
    isStarting: boolean
    sync: () => Promise<void>
}

export interface SupplierDumpStatusOptions {
    // Called when a running sync finishes. Defaults to refreshing the
    // server-rendered page.
    onFinished?: () => void
}

export function useSupplierDumpStatus(
    options?: SupplierDumpStatusOptions,
): SupplierDumpStatusHook {
    const router = useRouter()
    const onFinished = options?.onFinished

    const { data, error, isLoading, mutate } = useSWR(
        "/v1/suppliers/dump/status",
        getSupplierDumpStatus,
        {
            // The sync usually finishes in a few seconds, so poll frequently
            // while it is running and back off when idle.
            refreshInterval: (latest) =>
                latest?.status === SupplierDumpStatus.Dumping
                    ? 2 * 1000
                    : 30 * 1000,
        },
    )

    const isDumping = data?.status === SupplierDumpStatus.Dumping

    // When a sync finishes, refresh the server-rendered list so the latest
    // suppliers are shown without a manual page reload.
    const wasDumping = useRef(false)
    useEffect(() => {
        if (wasDumping.current && !isDumping) {
            if (onFinished) {
                onFinished()
            } else {
                router.refresh()
            }
        }
        wasDumping.current = isDumping
    }, [isDumping, router, onFinished])

    const [isStarting, setIsStarting] = useState(false)

    const sync = async (): Promise<void> => {
        setIsStarting(true)
        try {
            await dumpSuppliers()
        } finally {
            // Refresh the status so the UI reflects the in-progress sync, also
            // when it failed because another sync is already running.
            await mutate()
            setIsStarting(false)
        }
    }

    return {
        isDumping,
        isLoading,
        error,
        isStarting,
        sync,
    }
}

export interface SuppliersHook {
    data?: SuppliersResponse
    isLoading: boolean
    error?: Error
    mutate: () => Promise<unknown>
}

// Suppliers synced from Vmedis. Pass enabled = false to skip fetching.
export function useSuppliers(enabled: boolean = true): SuppliersHook {
    const { data, error, isLoading, mutate } = useSWR(
        enabled ? "/v1/suppliers" : null,
        () => getSuppliers(),
        { revalidateOnFocus: false },
    )

    return { data, error, isLoading, mutate }
}

// What the create SP dialog needs: templates, signer, Vmedis supplier page.
// Pass enabled = false to skip fetching.
export function usePurchaseOrderLetterOptions(enabled: boolean = true) {
    return useSWR<PurchaseOrderLetterOptions>(
        enabled ? "/v1/procurements/purchase-orders/options" : null,
        () => getPurchaseOrderLetterOptions(),
        { revalidateOnFocus: false },
    )
}

// What Vmedis has on the drugs with the codes, for a controlled SP template.
// Pass undefined as the template to skip fetching.
export function usePurchaseOrderLetterItemDetails(
    templateId: string | undefined,
    codes: string[],
) {
    return useSWR<PurchaseOrderLetterItemDetails[]>(
        templateId && codes.length > 0
            ? ["/v1/procurements/purchase-orders/item-details", templateId, codes.join(",")]
            : null,
        () => getPurchaseOrderLetterItemDetails(templateId as string, codes),
        { revalidateOnFocus: false },
    )
}

// A stored SP with its items. Pass undefined to skip fetching.
export function usePurchaseOrderLetter(id: number | undefined) {
    return useSWR<PurchaseOrderLetterDetail>(
        id !== undefined ? `/v1/procurements/purchase-orders/${id}` : null,
        () => getPurchaseOrderLetter(id as number),
        // Stored SPs only change when cancelled, which mutates this key.
        { revalidateOnFocus: false, revalidateIfStale: false },
    )
}

export interface TokenRefreshStatusHook {
    isRefreshing: boolean
    isLoading: boolean
    error?: Error
    // Whether a refresh request triggered from this client is in flight.
    isStarting: boolean
    refresh: () => Promise<void>
}

export function useTokenRefreshStatus(): TokenRefreshStatusHook {
    const router = useRouter()

    const { data, error, isLoading, mutate } = useSWR(
        "/v2/vmedis/tokens/refresh/status",
        getTokenRefreshStatus,
        {
            // The refresh finishes fairly quickly, so poll frequently while it
            // is running and back off when idle.
            refreshInterval: (latest) =>
                latest?.status === TokenRefreshStatus.Refreshing
                    ? 2 * 1000
                    : 30 * 1000,
        },
    )

    const isRefreshing = data?.status === TokenRefreshStatus.Refreshing

    // When a refresh finishes, refresh the server-rendered table so the latest
    // token statuses are shown without a manual page reload.
    const wasRefreshing = useRef(false)
    useEffect(() => {
        if (wasRefreshing.current && !isRefreshing) {
            router.refresh()
        }
        wasRefreshing.current = isRefreshing
    }, [isRefreshing, router])

    const [isStarting, setIsStarting] = useState(false)

    const refresh = async (): Promise<void> => {
        setIsStarting(true)
        try {
            await refreshTokens()
            // Refresh the status so the UI reflects the in-progress refresh.
            await mutate()
        } finally {
            setIsStarting(false)
        }
    }

    return {
        isRefreshing,
        isLoading,
        error,
        isStarting,
        refresh,
    }
}

export interface PurchaseOrdersHook {
    data?: Record<string, ProcurementRecommendation>
    computedAt?: Date
    isLoading: boolean
    error?: Error

    refresh: () => Promise<void>
    setData: (key: string, value: ProcurementRecommendation) => void
    deleteData: (key: string) => void
}

// We use Zustand to make it easier to persist the data in localStorage.
export const usePurchaseOrders = create<PurchaseOrdersHook>()(
    devtools(
        persist(
            (set): PurchaseOrdersHook => ({
                isLoading: false,
                refresh: async () => {
                    set({ isLoading: true })
                    try {
                        const data: ProcurementRecommendationsResponse =
                            await getProcurementRecommendations()
                        const keyedData: Record<
                            string,
                            ProcurementRecommendation
                        > = data.recommendations.reduce(
                            (
                                acc,
                                curr,
                            ): Record<string, ProcurementRecommendation> => ({
                                ...acc,
                                [curr.drug.vmedisCode]: curr,
                            }),
                            {},
                        )

                        set({
                            data: keyedData,
                            computedAt: data.computedAt,
                            error: undefined,
                        })
                    } catch (error) {
                        if (error instanceof Error) {
                            set({ error })
                        } else {
                            set({
                                error: new Error(
                                    "Unknown error: " + JSON.stringify(error),
                                ),
                            })
                        }
                    }

                    set({ isLoading: false })
                },
                setData: (key, value) => {
                    set((state) => ({
                        data: {
                            ...state.data,
                            [key]: value,
                        },
                    }))
                },
                deleteData: (key) => {
                    set((state) => {
                        const newData = { ...state.data }
                        delete newData[key]
                        return { data: newData }
                    })
                },
            }),
            {
                name: "procurement-recommendations",
                storage: {
                    getItem: (key) => {
                        const item = localStorage.getItem(key)
                        if (item === null) return null

                        return superjson.parse<
                            StorageValue<PurchaseOrdersHook>
                        >(item)
                    },
                    setItem: (key, value) => {
                        localStorage.setItem(key, superjson.stringify(value))
                    },
                    removeItem: (key) => localStorage.removeItem(key),
                },
            },
        ),
    ),
)

// Salary hooks. Pass `undefined` for a required argument (or `enabled: false`) to skip fetching.
// Keys are shared, so e.g. the remove-components dialog and the page reading the same
// employee/month see the same cache.

const salarySWRConfig = { revalidateOnFocus: false }

export function useSalary(
    employeeID: number | undefined,
    month: string | undefined,
    session: Session | null,
) {
    return useSWR(
        employeeID !== undefined && month && session
            ? ["salary", employeeID, month]
            : null,
        ([, employeeID, month]) => getSalary(employeeID, month, session),
        {
            ...salarySWRConfig,
            onError: (error) => console.error("Failed to load salary:", error),
        },
    )
}

export function useSalaryStaticComponents(
    employeeID: number | undefined,
    session: Session | null,
) {
    return useSWR(
        employeeID !== undefined && session
            ? ["salary-static-components", employeeID]
            : null,
        ([, employeeID]) => getSalaryStaticComponents(employeeID, session),
        {
            ...salarySWRConfig,
            onError: (error) =>
                console.error("Failed to load static components:", error),
        },
    )
}

export function useSalaryAdditionalComponents(
    employeeID: number | undefined,
    month: string | undefined,
    session: Session | null,
    enabled = true,
) {
    return useSWR(
        enabled && employeeID !== undefined && month && session
            ? ["salary-additional-components", employeeID, month]
            : null,
        ([, employeeID, month]) =>
            getSalaryAdditionalComponents(employeeID, month, session),
        {
            ...salarySWRConfig,
            onError: (error) =>
                console.error("Failed to load additional components:", error),
        },
    )
}

export function useSalaryExtraInfos(
    employeeID: number | undefined,
    month: string | undefined,
    session: Session | null,
    enabled = true,
) {
    return useSWR(
        enabled && employeeID !== undefined && month && session
            ? ["salary-extra-infos", employeeID, month]
            : null,
        ([, employeeID, month]) => getSalaryExtraInfos(employeeID, month, session),
        {
            ...salarySWRConfig,
            onError: (error) => console.error("Failed to load extra infos:", error),
        },
    )
}

export function useSalarySnapshots(
    month: string | undefined,
    employeeID: number | undefined,
    session: Session | null,
) {
    return useSWR(
        month && session ? ["salary-snapshots", month, employeeID ?? null] : null,
        ([, month, employeeID]) =>
            getSalarySnapshots(
                { month, employeeID: employeeID ?? undefined },
                session,
            ),
        {
            ...salarySWRConfig,
            onError: (error) => console.error("Failed to load snapshots:", error),
        },
    )
}

// The employees' debts as of a month. They are read live from Vmedis, so a
// failure waits for the admin's Coba lagi instead of retrying by itself.
export function useEmployeeDebts(month: string) {
    return useSWR(["employee-debts", month], ([, month]) => getEmployeeDebts(month), {
        ...salarySWRConfig,
        revalidateOnReconnect: false,
        shouldRetryOnError: false,
        onError: (error) => console.error("Failed to load employee debts:", error),
    })
}

// The Vmedis journal of a snapshot. Never cached by SWR across focus: it
// changes only when someone posts.
export function useSalarySnapshotJournal(snapshotID: number | undefined) {
    return useSWR(
        snapshotID !== undefined ? ["salary-snapshot-journal", snapshotID] : null,
        ([, snapshotID]) => getSalarySnapshotJournal(snapshotID),
        {
            ...salarySWRConfig,
            onError: (error) => console.error("Failed to load snapshot journal:", error),
        },
    )
}

// The journals of several snapshots, for posting them in bulk. Loads nothing
// while snapshotIDs is undefined.
export function useSalarySnapshotJournals(snapshotIDs: number[] | undefined) {
    return useSWR(
        snapshotIDs !== undefined ? ["salary-snapshot-journals", ...snapshotIDs] : null,
        ([, ...ids]) => getSalarySnapshotJournals(ids as number[]),
        {
            ...salarySWRConfig,
            onError: (error) => console.error("Failed to load snapshot journals:", error),
        },
    )
}

// The OCBC transfer file preview of a month, of one employee when employeeID
// is set. Pass month undefined to not fetch (e.g. while the dialog is closed).
export function useBIFASTPreview(month: string | undefined, employeeID: number | undefined) {
    return useSWR(
        month !== undefined ? ["salary-bifast-preview", month, employeeID] : null,
        ([, month, employeeID]) => getBIFASTPreview(month, employeeID),
        {
            ...salarySWRConfig,
            onError: (error) => console.error("Failed to load BI-FAST preview:", error),
        },
    )
}

// OCBC's BI-FAST participant banks. They change rarely.
export function useBIFASTParticipants() {
    return useSWR("salary-bifast-participants", () => getBIFASTParticipants(), {
        ...salarySWRConfig,
        revalidateIfStale: false,
        onError: (error) => console.error("Failed to load BI-FAST participants:", error),
    })
}

// An employee's bank account, null when there is none.
export function useBankAccount(employeeID: number | undefined) {
    return useSWR(
        employeeID !== undefined ? ["salary-bank-account", employeeID] : null,
        ([, employeeID]) => getBankAccount(employeeID),
        {
            ...salarySWRConfig,
            onError: (error) => console.error("Failed to load bank account:", error),
        },
    )
}

// Pembayaran Hutang. The debts come from Vmedis on every load and are never
// reused across visits: what is owed changes whenever a payment is recorded.
export function useDebts() {
    return useSWR("debt-payments-debts", () => getDebts(), {
        revalidateOnFocus: false,
        revalidateIfStale: true,
        onError: (error) => console.error("Failed to load debts:", error),
    })
}

// OCBC's BI-FAST participant banks, from the proxy (STAFF can read it). They
// change rarely.
export function useDebtPaymentBankParticipants() {
    return useSWR("debt-payments-bank-participants", () => getDebtPaymentBankParticipants(), {
        revalidateOnFocus: false,
        revalidateIfStale: false,
        onError: (error) => console.error("Failed to load BI-FAST participants:", error),
    })
}

// The saved payees of manual transfers. Saving one revalidates this key.
export const debtPaymentPayeesKey = "debt-payments-payees"

export function useDebtPaymentPayees() {
    return useSWR(debtPaymentPayeesKey, () => listDebtPaymentPayees(), {
        revalidateOnFocus: false,
        onError: (error) => console.error("Failed to load saved payees:", error),
    })
}

export function useDebtPaymentPayeeChanges(id: number | undefined) {
    return useSWR(id !== undefined ? ["debt-payments-payee-changes", id] : null, ([, id]) => getDebtPaymentPayeeChanges(id), {
        revalidateOnFocus: false,
    })
}

export function useDebtPaymentFiles(filters: FileFilters) {
    return useSWR(["debt-payments-files", filters], ([, filters]) => listDebtPaymentFiles(filters), {
        revalidateOnFocus: false,
        keepPreviousData: true,
    })
}

export function useDebtPaymentFileCreators() {
    return useSWR("debt-payments-file-creators", () => listDebtPaymentFileCreators(), {
        revalidateOnFocus: false,
    })
}

export function useDebtPaymentFile(id: number | undefined) {
    return useSWR(id !== undefined ? ["debt-payments-file", id] : null, ([, id]) => getDebtPaymentFile(id), {
        revalidateOnFocus: false,
    })
}

// Every supplier's saved account, for Daftar Supplier. Saving a supplier's
// account revalidates this key and that supplier's key.
export const supplierBankAccountsKey = "debt-payments-bank-accounts"

export function supplierBankAccountKey(vmedisId: number) {
    return ["debt-payments-supplier-bank-account", vmedisId] as const
}

export function useSupplierBankAccounts() {
    return useSWR(supplierBankAccountsKey, () => listSupplierBankAccounts(), {
        revalidateOnFocus: false,
        onError: (error) => console.error("Failed to load supplier bank accounts:", error),
    })
}

export function useSupplierBankAccount(vmedisId: number | undefined) {
    return useSWR(
        vmedisId !== undefined ? supplierBankAccountKey(vmedisId) : null,
        ([, vmedisId]) => getSupplierBankAccount(vmedisId),
        { revalidateOnFocus: false },
    )
}

// Uangkan Cuti of a salary month.
export function useLeaveConversions(month: string) {
    return useSWR(["leave-conversions", month], ([, month]) => getLeaveConversions(month), {
        ...salarySWRConfig,
        onError: (error) => console.error("Failed to load leave conversions:", error),
    })
}
