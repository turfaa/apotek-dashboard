import { isPageAllowed, splitPath } from "@/lib/access"
import { Role } from "@/lib/api/auth"

// The sidebar menu. Which roles see a page comes from the page access table
// in lib/access.ts: a page is listed only if the role may open it, and a
// group only if at least one of its pages is listed.

// Named icons, so this module stays free of React and the sidebar picks the
// component.
export type NavIcon =
    | "ringkasan"
    | "harga"
    | "penjualan"
    | "pemesanan"
    | "faktur"
    | "supplier"
    | "stok"
    | "karyawan"
    | "gaji"
    | "pengaturan"

export interface NavPage {
    name: string
    href: string
}

export interface NavGroup {
    name: string
    icon: NavIcon
    pages: NavPage[]
}

const menu: NavGroup[] = [
    {
        name: "Ringkasan",
        icon: "ringkasan",
        pages: [{ name: "Ringkasan", href: "/statistics" }],
    },
    {
        name: "Daftar Harga",
        icon: "harga",
        pages: [{ name: "Daftar Harga", href: "/price-list" }],
    },
    {
        name: "Penjualan",
        icon: "penjualan",
        pages: [
            { name: "Daftar Penjualan", href: "/sales/invoices" },
            { name: "Retur Penjualan", href: "/sales/returns" },
            { name: "Obat Terjual", href: "/sold-drugs" },
            { name: "Harga Jual Terakhir", href: "/sales/by-drug" },
            { name: "Laporan Shift", href: "/shifts" },
        ],
    },
    {
        name: "Pemesanan",
        icon: "pemesanan",
        pages: [
            { name: "Buat Pesanan", href: "/procurements/purchase-order" },
            { name: "Riwayat Surat Pesanan", href: "/procurements/purchase-orders" },
            { name: "Obat Tertolak", href: "/procurements/rejected-drugs" },
        ],
    },
    {
        name: "Faktur & Hutang",
        icon: "faktur",
        pages: [
            { name: "Daftar Faktur Pembelian", href: "/procurements/invoices" },
            { name: "Kalkulator Faktur", href: "/procurements/invoice-calculator" },
            { name: "Pembayaran Hutang", href: "/procurements/debt-payments" },
        ],
    },
    {
        name: "Supplier",
        icon: "supplier",
        pages: [
            { name: "Daftar Supplier", href: "/procurements/suppliers" },
            { name: "Rekap per Supplier", href: "/procurements/by-supplier" },
            { name: "Harga Beli Terakhir", href: "/procurements/by-drug" },
        ],
    },
    {
        name: "Stok Opname",
        icon: "stok",
        pages: [
            { name: "Harus Stok Opname", href: "/stock-opnames/drugs-to-stock-opname" },
            { name: "Laporan Stok Opname", href: "/stock-opnames" },
        ],
    },
    {
        name: "Karyawan",
        icon: "karyawan",
        pages: [
            { name: "Kehadiran", href: "/attendances" },
            { name: "Laporan Pekerjaan", href: "/works/logs" },
            { name: "Penjualan Barang ED", href: "/ed-sales" },
            { name: "Data Karyawan", href: "/employees" },
            { name: "Kuota Kehadiran", href: "/attendances/quotas" },
        ],
    },
    {
        name: "Gaji",
        icon: "gaji",
        pages: [
            { name: "Kalkulator Gaji", href: "/salary/calculator" },
            { name: "Komponen Statis", href: "/salary/static-components" },
            { name: "Komponen Tambahan", href: "/salary/additional-components" },
            { name: "Kasbon Karyawan", href: "/salary/kasbon" },
            { name: "Informasi Tambahan", href: "/salary/extra-infos" },
            { name: "Uangkan Cuti", href: "/salary/leave-conversions" },
            { name: "Snapshot Gaji", href: "/salary/snapshots" },
        ],
    },
    {
        name: "Pengaturan",
        icon: "pengaturan",
        pages: [
            { name: "Jenis Pekerjaan", href: "/works/types" },
            { name: "Jenis Kehadiran", href: "/attendances/types" },
            { name: "Token Vmedis", href: "/vmedis/tokens" },
            { name: "Asisten AI", href: "/assistant" },
        ],
    },
]

export function allowedNavigation(role?: Role | null): NavGroup[] {
    return menu
        .map((group) => ({
            ...group,
            pages: group.pages.filter((page) => isPageAllowed(page.href, role)),
        }))
        .filter((group) => group.pages.length > 0)
}

// Where "/" leads: the first page of the role's menu.
export function homepage(role?: Role | null): string {
    return allowedNavigation(role)[0]?.pages[0]?.href ?? "/price-list"
}

// The menu page the current path belongs to: the longest menu path that the
// path equals or sits under, by whole segments. "/" is the landing page.
export function activePage(
    pathname: string,
    groups: NavGroup[],
    home: string,
): NavPage | undefined {
    const path = splitPath(pathname === "/" ? home : pathname)
    let best: NavPage | undefined
    let bestLength = -1

    for (const page of groups.flatMap((g) => g.pages)) {
        const segments = splitPath(page.href)
        const under = segments.every((segment, i) => path[i] === segment)
        if (under && segments.length > bestLength) {
            best = page
            bestLength = segments.length
        }
    }

    return best
}

export interface PageHit {
    page: NavPage
    group: string
}

export function searchPages(groups: NavGroup[], query: string): PageHit[] {
    const q = query.trim().toLowerCase()
    if (!q) return []

    return groups.flatMap((group) =>
        group.pages
            .filter((page) => `${page.name} ${group.name}`.toLowerCase().includes(q))
            .map((page) => ({ page, group: group.name })),
    )
}
