import { fetchAPI } from "@/lib/api/base"
import { Session } from "next-auth"

export interface Employee {
    id: number
    name: string
    shiftFee: number
    showInAttendances: boolean
    isActive: boolean
    // Where OCBC notifies the employee of their salary transfer. Null when
    // none. STAFF can read it through the API, but only ADMIN pages show it.
    email: string | null
    // The employee's name as Sales and username as Kasir in Vmedis, used to
    // find who gets the bonus of a Penjualan Barang ED. Null when unlinked.
    vmedisSalesmanName: string | null
    vmedisCashierUsername: string | null
    createdAt: Date
    updatedAt: Date
}

export interface UnderlyingEmployee {
    id: number
    name: string
    shiftFee: string
    showInAttendances: boolean
    isActive?: boolean
    email?: string | null
    vmedisSalesmanName?: string | null
    vmedisCashierUsername?: string | null
    createdAt: string
    updatedAt: string
}

export async function getEmployees(
    session?: Session | null,
): Promise<Employee[]> {
    const underlyingEmployees = await fetchAPI<UnderlyingEmployee[]>(
        "GET",
        "/employees",
        null,
        {
            next: {
                revalidate: 0, // Don't cache, always revalidate.
            },
        },
        {
            forHRIS: true,
            session: session,
        },
    )

    return underlyingEmployees.map(convertUnderlyingEmployee)
}

export function convertUnderlyingEmployee(
    underlyingEmployee: UnderlyingEmployee,
): Employee {
    return {
        id: underlyingEmployee.id,
        name: underlyingEmployee.name,
        shiftFee: parseFloat(underlyingEmployee.shiftFee),
        showInAttendances: underlyingEmployee.showInAttendances,
        // Older HRIS versions do not send isActive yet.
        isActive: underlyingEmployee.isActive ?? true,
        email: underlyingEmployee.email ?? null,
        vmedisSalesmanName: underlyingEmployee.vmedisSalesmanName ?? null,
        vmedisCashierUsername: underlyingEmployee.vmedisCashierUsername ?? null,
        createdAt: new Date(underlyingEmployee.createdAt),
        updatedAt: new Date(underlyingEmployee.updatedAt),
    }
}

export async function getEmployee(
    id: number,
    session?: Session | null,
): Promise<Employee> {
    const underlyingEmployee = await fetchAPI<UnderlyingEmployee>(
        "GET",
        `/employees/${id}`,
        null,
        {
            next: {
                revalidate: 0, // Don't cache, always revalidate.
            },
        },
        {
            forHRIS: true,
            session: session,
        },
    )

    return convertUnderlyingEmployee(underlyingEmployee)
}

export async function createEmployee(
    name: string,
    shiftFee: number,
    // Empty for none.
    email: string,
    session?: Session | null,
): Promise<Employee> {
    return fetchAPI<Employee>(
        "POST",
        "/employees",
        { name, shiftFee, email },
        {},
        {
            forHRIS: true,
            session: session,
        },
    )
}

export interface UpdateEmployeeRequest {
    name: string
    shiftFee: number
    showInAttendances: boolean
    isActive: boolean
    // An empty string removes it.
    email: string
    // An empty string unlinks the Vmedis account.
    vmedisSalesmanName: string
    vmedisCashierUsername: string
}

// Another employee already has the Vmedis Sales name or Kasir username.
export class VmedisNameTakenError extends Error {
    constructor(message: string) {
        super(message)
        this.name = "VmedisNameTakenError"
    }
}

// Updates the employee from the browser.
export async function updateEmployee(id: number, request: UpdateEmployeeRequest): Promise<Employee> {
    const res = await fetch(`/api/employees/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request),
    })

    if (res.status === 409) {
        const data = await res.json().catch(() => null)
        throw new VmedisNameTakenError(data?.error ?? data?.message ?? "Nama Vmedis sudah dipakai karyawan lain.")
    }
    if (!res.ok) {
        throw new Error(`Failed to update the employee: ${res.status}`)
    }

    return convertUnderlyingEmployee(await res.json())
}
