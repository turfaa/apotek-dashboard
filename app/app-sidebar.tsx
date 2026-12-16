"use client"

import Logo from "@/app/icon.png"
import PrintTrigger from "@/app/print-trigger"
import { ShellProvider } from "@/app/shell-context"
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from "@/components/ui/collapsible"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet"
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/components/ui/tooltip"
import { Role } from "@/lib/api/auth"
import {
    activePage,
    NavGroup,
    NavIcon,
    NavPage,
    searchPages,
} from "@/lib/navigation"
import { usePrintMode } from "@/lib/print-mode"
import {
    initials,
    roleLabel,
    saveCookie,
    SIDEBAR_GROUPS_COOKIE,
    SIDEBAR_MODE_COOKIE,
    SidebarMode,
} from "@/lib/sidebar-state"
import { cn } from "@/lib/utils"
import {
    ChartColumn,
    ChevronRight,
    ClipboardList,
    FileText,
    LucideIcon,
    Menu,
    Package,
    PanelLeftClose,
    PanelLeftOpen,
    ReceiptText,
    Search,
    SlidersHorizontal,
    Tag,
    Truck,
    Users,
    Wallet,
} from "lucide-react"
import { signOut } from "next-auth/react"
import Image from "next/image"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useState } from "react"

const icons: Record<NavIcon, LucideIcon> = {
    ringkasan: ChartColumn,
    harga: Tag,
    penjualan: ReceiptText,
    pemesanan: ClipboardList,
    faktur: FileText,
    supplier: Truck,
    stok: Package,
    karyawan: Users,
    gaji: Wallet,
    pengaturan: SlidersHorizontal,
}

// The window widths where "auto" shows icons only; must match the rail
// variant in app/globals.css.
const AUTO_RAIL_QUERY = "(min-width: 768px) and (max-width: 1023.98px)"

export interface SidebarUser {
    name?: string | null
    email?: string | null
    role?: Role
}

interface AppSidebarProps {
    user: SidebarUser
    groups: NavGroup[]
    home: string
    initialMode: SidebarMode
    initialOpenGroups: string[]
    children: React.ReactNode
}

// The frame for ADMIN and STAFF: a sidebar from 768px, a drawer below it
// (FR-1, FR-4 to FR-7). Its state is kept in cookies (lib/sidebar-state.ts).
export default function AppSidebar({
    user,
    groups,
    home,
    initialMode,
    initialOpenGroups,
    children,
}: AppSidebarProps): React.ReactElement {
    const [mode, setMode] = useState<SidebarMode>(initialMode)
    const [openGroups, setOpenGroups] = useState<string[]>(initialOpenGroups)
    const [drawerOpen, setDrawerOpen] = useState(false)
    const { isPrintMode } = usePrintMode(user.role)

    function toggleMode(): void {
        const showing =
            mode === "auto"
                ? window.matchMedia(AUTO_RAIL_QUERY).matches
                    ? "collapsed"
                    : "expanded"
                : mode
        const next = showing === "collapsed" ? "expanded" : "collapsed"
        setMode(next)
        saveCookie(SIDEBAR_MODE_COOKIE, next)
    }

    function toggleGroup(name: string, open: boolean): void {
        const next = open
            ? [...openGroups.filter((g) => g !== name), name]
            : openGroups.filter((g) => g !== name)
        setOpenGroups(next)
        saveCookie(SIDEBAR_GROUPS_COOKIE, JSON.stringify(next))
    }

    const nav = { groups, home, openGroups, toggleGroup, user }

    return (
        <ShellProvider value={{ canPrint: true }}>
            <TooltipProvider delayDuration={200}>
                <PrintTrigger role={user.role} />
                {/* --shell-top: the height of the phone menu bar, for pages
                    that size themselves to the window (Kehadiran). */}
                <div
                    data-sidebar={mode}
                    className="min-h-dvh max-md:[--shell-top:3.5rem] md:flex"
                >
                    {/* Phones: a bar with the menu button; the menu opens as a drawer. */}
                    <div
                        className={cn(
                            "sticky top-0 z-30 flex h-14 items-center gap-1 bg-sidebar px-2 md:hidden print:hidden",
                            isPrintMode && "hidden",
                        )}
                    >
                        <button
                            type="button"
                            aria-label="Buka menu"
                            onClick={() => setDrawerOpen(true)}
                            className={iconButton}
                        >
                            <Menu className="size-[22px]" aria-hidden />
                        </button>
                        <Link href="/" className="rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                            <Image src={Logo} alt="Apotek Aulia Farma" width={36} height={36} priority />
                        </Link>
                    </div>
                    <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
                        <SheetContent
                            side="left"
                            className="flex w-[312px] max-w-[85vw] flex-col gap-3 bg-sidebar p-3 pt-5"
                        >
                            <SheetTitle className="sr-only">Menu</SheetTitle>
                            <FullMenu {...nav} touch onNavigate={() => setDrawerOpen(false)} />
                        </SheetContent>
                    </Sheet>

                    {/* From 768px: the sidebar, full width or icons only. */}
                    <aside
                        aria-label="Menu utama"
                        className={cn(
                            "sticky top-0 hidden h-dvh w-64 shrink-0 flex-col bg-sidebar md:flex rail:w-[72px] print:hidden",
                            isPrintMode && "md:hidden",
                        )}
                    >
                        <div className="flex min-h-0 flex-1 flex-col gap-3 p-3 pt-5 rail:hidden">
                            <FullMenu {...nav} onCollapse={toggleMode} />
                        </div>
                        <div className="hidden min-h-0 flex-1 flex-col items-center gap-1 px-3 pb-4 pt-5 rail:flex">
                            <RailMenu {...nav} onExpand={toggleMode} />
                        </div>
                    </aside>

                    <div className="min-w-0 flex-1">{children}</div>
                </div>
            </TooltipProvider>
        </ShellProvider>
    )
}

interface MenuProps {
    groups: NavGroup[]
    home: string
    openGroups: string[]
    toggleGroup: (name: string, open: boolean) => void
    user: SidebarUser
}

const iconButton =
    "grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"

const rowBase =
    "flex w-full items-center gap-3 rounded-full px-3 text-left text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"

function rowLook(current: boolean): string {
    return current
        ? "bg-primary text-primary-foreground"
        : "text-foreground hover:bg-accent"
}

function FullMenu({
    groups,
    home,
    openGroups,
    toggleGroup,
    user,
    touch = false,
    onCollapse,
    onNavigate,
}: MenuProps & {
    // Phones get 44px rows (NFR-3).
    touch?: boolean
    onCollapse?: () => void
    onNavigate?: () => void
}): React.ReactElement {
    const pathname = usePathname()
    const active = activePage(pathname, groups, home)
    const [query, setQuery] = useState("")
    // The current page's group is always open, unless closed on this page.
    const [closedHere, setClosedHere] = useState<string | null>(null)
    const hits = searchPages(groups, query)
    const rowHeight = touch ? "min-h-11" : "min-h-9"

    return (
        <>
            <div className="flex items-center justify-between pl-3 pr-1">
                <Link href="/" onClick={onNavigate} className="rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <Image src={Logo} alt="Apotek Aulia Farma" width={48} height={48} />
                </Link>
                {onCollapse && (
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <button
                                type="button"
                                aria-label="Ciutkan menu"
                                onClick={onCollapse}
                                className={iconButton}
                            >
                                <PanelLeftClose className="size-5" aria-hidden />
                            </button>
                        </TooltipTrigger>
                        <TooltipContent side="right" sideOffset={18}>Ciutkan menu</TooltipContent>
                    </Tooltip>
                )}
            </div>

            {groups.length > 3 && (
                <label className="flex h-10 items-center gap-2.5 rounded-full border bg-background px-3.5 text-muted-foreground focus-within:ring-2 focus-within:ring-ring">
                    <Search className="size-4 shrink-0" aria-hidden />
                    <input
                        type="search"
                        aria-label="Cari halaman"
                        placeholder="Cari halaman"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
                    />
                </label>
            )}

            <nav aria-label="Halaman" className="-mx-1 flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-1">
                {query.trim() ? (
                    hits.length > 0 ? (
                        hits.map(({ page, group }) => (
                            <PageLink
                                key={page.href}
                                page={page}
                                current={page === active}
                                onNavigate={onNavigate}
                                className={cn(rowBase, rowHeight, "py-1.5")}
                            >
                                <span className="flex flex-col">
                                    {page.name}
                                    <span className="text-xs font-normal opacity-80">{group}</span>
                                </span>
                            </PageLink>
                        ))
                    ) : (
                        <p className="mx-3 my-2 text-sm text-muted-foreground">
                            Tidak ada halaman dengan nama itu. Coba kata lain.
                        </p>
                    )
                ) : (
                    groups.map((group) => {
                        const Icon = icons[group.icon]

                        if (group.pages.length === 1) {
                            const page = group.pages[0]
                            return (
                                <PageLink
                                    key={group.name}
                                    page={page}
                                    current={page === active}
                                    onNavigate={onNavigate}
                                    className={cn(rowBase, rowHeight)}
                                >
                                    <Icon className="size-[18px] shrink-0" aria-hidden />
                                    {page.name}
                                </PageLink>
                            )
                        }

                        const hasActive = active !== undefined && group.pages.includes(active)
                        const open = hasActive
                            ? closedHere !== `${group.name}|${pathname}`
                            : openGroups.includes(group.name)

                        return (
                            <Collapsible
                                key={group.name}
                                open={open}
                                onOpenChange={(next) =>
                                    hasActive
                                        ? setClosedHere(next ? null : `${group.name}|${pathname}`)
                                        : toggleGroup(group.name, next)
                                }
                            >
                                <CollapsibleTrigger className={cn(rowBase, rowHeight, "hover:bg-accent")}>
                                    <Icon className="size-[18px] shrink-0" aria-hidden />
                                    <span className="flex-1">{group.name}</span>
                                    <ChevronRight
                                        className={cn("size-3.5 shrink-0 text-muted-foreground transition-transform", open && "rotate-90")}
                                        aria-hidden
                                    />
                                </CollapsibleTrigger>
                                <CollapsibleContent className="flex flex-col gap-0.5 pb-2 pl-[30px] pt-0.5">
                                    {group.pages.map((page) => (
                                        <PageLink
                                            key={page.href}
                                            page={page}
                                            current={page === active}
                                            onNavigate={onNavigate}
                                            className={cn(rowBase, touch ? "min-h-11" : "min-h-[34px]", "font-normal", page === active && "font-medium")}
                                        >
                                            {page.name}
                                        </PageLink>
                                    ))}
                                </CollapsibleContent>
                            </Collapsible>
                        )
                    })
                )}
            </nav>

            <div className="flex items-center gap-2.5 border-t border-sidebar-border pt-3">
                <Avatar user={user} />
                <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm font-semibold">{user.name ?? user.email}</span>
                    <span className="text-xs text-muted-foreground">{roleLabel(user.role)}</span>
                </span>
                <button
                    type="button"
                    onClick={() => signOut()}
                    className={cn(rowBase, "w-auto", touch ? "min-h-11" : "min-h-9")}
                >
                    Keluar
                </button>
            </div>
        </>
    )
}

function RailMenu({
    groups,
    home,
    user,
    onExpand,
}: MenuProps & { onExpand: () => void }): React.ReactElement {
    const pathname = usePathname()
    const active = activePage(pathname, groups, home)
    const [openFlyout, setOpenFlyout] = useState<string | null>(null)

    return (
        <>
            <Link href="/" className="mb-3 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <Image src={Logo} alt="Apotek Aulia Farma" width={40} height={40} />
            </Link>

            <nav aria-label="Halaman" className="flex min-h-0 flex-1 flex-col items-center gap-1 overflow-y-auto">
                {groups.map((group) => {
                    const Icon = icons[group.icon]
                    const hasActive = active !== undefined && group.pages.includes(active)
                    const look = cn(
                        "grid size-11 shrink-0 place-items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        rowLook(hasActive),
                    )

                    if (group.pages.length === 1) {
                        const page = group.pages[0]
                        return (
                            <Tooltip key={group.name}>
                                <TooltipTrigger asChild>
                                    <Link
                                        href={page.href}
                                        aria-label={page.name}
                                        aria-current={hasActive ? "page" : undefined}
                                        className={look}
                                    >
                                        <Icon className="size-5" aria-hidden />
                                    </Link>
                                </TooltipTrigger>
                                <TooltipContent side="right" sideOffset={18}>{page.name}</TooltipContent>
                            </Tooltip>
                        )
                    }

                    return (
                        <Popover
                            key={group.name}
                            open={openFlyout === group.name}
                            onOpenChange={(open) => setOpenFlyout(open ? group.name : null)}
                        >
                            <Tooltip>
                                <TooltipTrigger asChild>
                                    <PopoverTrigger aria-label={group.name} className={look}>
                                        <Icon className="size-5" aria-hidden />
                                    </PopoverTrigger>
                                </TooltipTrigger>
                                <TooltipContent side="right" sideOffset={18}>{group.name}</TooltipContent>
                            </Tooltip>
                            <PopoverContent side="right" sideOffset={18} align="start" className="flex w-58 flex-col gap-0.5 rounded-2xl p-2.5">
                                <p className="px-3 pb-2 pt-1 text-sm font-semibold">{group.name}</p>
                                {group.pages.map((page) => (
                                    <PageLink
                                        key={page.href}
                                        page={page}
                                        current={page === active}
                                        onNavigate={() => setOpenFlyout(null)}
                                        className={cn(rowBase, "min-h-9")}
                                    >
                                        {page.name}
                                    </PageLink>
                                ))}
                            </PopoverContent>
                        </Popover>
                    )
                })}
            </nav>

            <Tooltip>
                <TooltipTrigger asChild>
                    <button type="button" aria-label="Lebarkan menu" onClick={onExpand} className={iconButton}>
                        <PanelLeftOpen className="size-5" aria-hidden />
                    </button>
                </TooltipTrigger>
                <TooltipContent side="right" sideOffset={18}>Lebarkan menu</TooltipContent>
            </Tooltip>

            <Popover>
                <PopoverTrigger
                    aria-label={`Akun: ${user.name ?? user.email}`}
                    className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                    <Avatar user={user} />
                </PopoverTrigger>
                <PopoverContent side="right" sideOffset={18} align="end" className="flex w-58 flex-col gap-2 rounded-2xl p-3">
                    <span className="flex flex-col">
                        <span className="text-sm font-semibold">{user.name ?? user.email}</span>
                        <span className="text-xs text-muted-foreground">{roleLabel(user.role)}</span>
                    </span>
                    <button type="button" onClick={() => signOut()} className={cn(rowBase, "min-h-9 hover:bg-accent")}>
                        Keluar
                    </button>
                </PopoverContent>
            </Popover>
        </>
    )
}

function PageLink({
    page,
    current,
    className,
    onNavigate,
    children,
}: {
    page: NavPage
    current: boolean
    className: string
    onNavigate?: () => void
    children: React.ReactNode
}): React.ReactElement {
    return (
        <Link
            href={page.href}
            aria-current={current ? "page" : undefined}
            onClick={onNavigate}
            className={cn(className, rowLook(current))}
        >
            {children}
        </Link>
    )
}

function Avatar({ user }: { user: SidebarUser }): React.ReactElement {
    return (
        <span
            aria-hidden
            className="grid size-9 shrink-0 place-items-center rounded-full bg-link text-[13px] font-semibold text-white"
        >
            {initials(user.name, user.email)}
        </span>
    )
}
