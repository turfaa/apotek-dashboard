import AppSidebar from "@/app/app-sidebar"
import PublicHeader from "@/app/public-header"
import { Role } from "@/lib/api/auth"
import { auth } from "@/lib/auth"
import { allowedNavigation, homepage } from "@/lib/navigation"
import {
    parseOpenGroups,
    parseSidebarMode,
    SIDEBAR_GROUPS_COOKIE,
    SIDEBAR_MODE_COOKIE,
} from "@/lib/sidebar-state"
import { cookies } from "next/headers"

// The frame around every page: a sidebar for ADMIN and STAFF (FR-1), a plain
// header for everyone else (FR-2). The sidebar's saved state comes from
// cookies, so the first paint already matches it (FR-10).
export default async function AppShell({
    children,
}: {
    children: React.ReactNode
}): Promise<React.ReactElement> {
    const session = await auth()
    const user = session?.user
    const role = user?.role

    if (role !== Role.ADMIN && role !== Role.STAFF) {
        return (
            <>
                <PublicHeader
                    user={user ? { name: user.name, email: user.email, role } : null}
                />
                {children}
            </>
        )
    }

    const store = await cookies()
    return (
        <AppSidebar
            user={{ name: user?.name, email: user?.email, role }}
            groups={allowedNavigation(role)}
            home={homepage(role)}
            initialMode={parseSidebarMode(store.get(SIDEBAR_MODE_COOKIE)?.value)}
            initialOpenGroups={parseOpenGroups(store.get(SIDEBAR_GROUPS_COOKIE)?.value)}
        >
            {children}
        </AppSidebar>
    )
}
