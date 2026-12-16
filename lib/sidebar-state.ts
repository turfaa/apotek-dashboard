import { Role } from "@/lib/api/auth"

// The sidebar's state lives in cookies, so the server renders it as the user
// left it (FR-4, FR-5, FR-10).

export const SIDEBAR_MODE_COOKIE = "sidebar_state"
export const SIDEBAR_GROUPS_COOKIE = "sidebar_groups"

// "auto" means no saved choice: CSS picks icons or full width by window
// width (see the rail variant in app/globals.css).
export type SidebarMode = "expanded" | "collapsed" | "auto"

export function parseSidebarMode(value?: string): SidebarMode {
    return value === "expanded" || value === "collapsed" ? value : "auto"
}

export function parseOpenGroups(value?: string): string[] {
    if (!value) return []
    try {
        const parsed: unknown = JSON.parse(decodeURIComponent(value))
        return Array.isArray(parsed)
            ? parsed.filter((v): v is string => typeof v === "string")
            : []
    } catch {
        return []
    }
}

// Browser-side: remember a choice for a year.
export function saveCookie(name: string, value: string): void {
    document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=31536000; samesite=lax`
}

export function initials(name?: string | null, email?: string | null): string {
    const words = (name ?? "").trim().split(/\s+/).filter(Boolean)
    if (words.length > 0) {
        return words
            .slice(0, 2)
            .map((w) => w[0].toUpperCase())
            .join("")
    }
    return email ? email[0].toUpperCase() : "?"
}

export function roleLabel(role?: Role | null): string {
    switch (role) {
        case Role.ADMIN:
            return "Admin"
        case Role.STAFF:
            return "Staff"
        case Role.RESELLER:
            return "Reseller"
        default:
            return "Tamu"
    }
}
