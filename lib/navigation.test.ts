import { test } from "node:test"
import assert from "node:assert/strict"
import { Role } from "./api/auth"
import { isPageAllowed } from "./access"
import {
    activePage,
    allowedNavigation,
    homepage,
    NavGroup,
    searchPages,
} from "./navigation"

const pagesOf = (groups: NavGroup[]) => groups.flatMap((g) => g.pages)

test("ADMIN sees all 34 menu pages, in the PRD's groups and order", () => {
    const groups = allowedNavigation(Role.ADMIN)
    assert.deepEqual(
        groups.map((g) => g.name),
        [
            "Ringkasan",
            "Daftar Harga",
            "Penjualan",
            "Pemesanan",
            "Faktur & Hutang",
            "Supplier",
            "Stok Opname",
            "Karyawan",
            "Gaji",
            "Pengaturan",
        ],
    )
    assert.equal(pagesOf(groups).length, 34)
    assert.deepEqual(
        groups.find((g) => g.name === "Penjualan")?.pages.map((p) => p.name),
        ["Daftar Penjualan", "Retur Penjualan", "Obat Terjual", "Harga Jual Terakhir", "Laporan Shift"],
    )
})

test("STAFF sees the 18 pages it may open", () => {
    const groups = allowedNavigation(Role.STAFF)
    assert.equal(pagesOf(groups).length, 18)
    assert.deepEqual(
        groups.map((g) => [g.name, g.pages.map((p) => p.name)]),
        [
            ["Daftar Harga", ["Daftar Harga"]],
            ["Penjualan", ["Obat Terjual", "Harga Jual Terakhir", "Laporan Shift"]],
            ["Pemesanan", ["Buat Pesanan", "Riwayat Surat Pesanan", "Obat Tertolak"]],
            ["Faktur & Hutang", ["Kalkulator Faktur", "Pembayaran Hutang"]],
            ["Supplier", ["Daftar Supplier", "Rekap per Supplier", "Harga Beli Terakhir"]],
            ["Stok Opname", ["Harus Stok Opname", "Laporan Stok Opname"]],
            ["Karyawan", ["Kehadiran", "Laporan Pekerjaan", "Penjualan Barang ED"]],
            ["Pengaturan", ["Token Vmedis"]],
        ],
    )
})

test("everyone else sees only Daftar Harga", () => {
    for (const role of [Role.RESELLER, Role.GUEST, null, undefined]) {
        assert.deepEqual(
            pagesOf(allowedNavigation(role)).map((p) => p.href),
            ["/price-list"],
            String(role),
        )
    }
})

test("every menu page appears once and is allowed for the roles that see it", () => {
    const hrefs = pagesOf(allowedNavigation(Role.ADMIN)).map((p) => p.href)
    assert.equal(new Set(hrefs).size, hrefs.length)

    for (const role of [Role.ADMIN, Role.STAFF, Role.RESELLER, Role.GUEST]) {
        for (const page of pagesOf(allowedNavigation(role))) {
            assert.ok(isPageAllowed(page.href, role), `${page.href} as ${role}`)
        }
    }
})

test("landing pages don't change", () => {
    assert.equal(homepage(Role.ADMIN), "/statistics")
    for (const role of [Role.STAFF, Role.RESELLER, Role.GUEST, null]) {
        assert.equal(homepage(role), "/price-list", String(role))
    }
})

test("the active page is the longest menu path the current path sits under", () => {
    const admin = allowedNavigation(Role.ADMIN)
    const cases: [string, string | undefined][] = [
        ["/", "Ringkasan"],
        ["/statistics", "Ringkasan"],
        ["/attendances", "Kehadiran"],
        ["/attendances/types", "Jenis Kehadiran"],
        ["/attendances/types/new", "Jenis Kehadiran"],
        ["/employees/3/edit", "Data Karyawan"],
        ["/employees/new", "Data Karyawan"],
        ["/salary/snapshots/5", "Snapshot Gaji"],
        ["/procurements/rejected-drugs/2", "Obat Tertolak"],
        ["/procurements/debt-payments/history", "Pembayaran Hutang"],
        ["/stock-opnames/list", "Laporan Stok Opname"],
        ["/works/types/new", "Jenis Pekerjaan"],
        // A path segment, not a string prefix.
        ["/statisticsx", undefined],
        ["/salary", undefined],
    ]
    for (const [path, name] of cases) {
        assert.equal(activePage(path, admin, homepage(Role.ADMIN))?.name, name, path)
    }

    const staff = allowedNavigation(Role.STAFF)
    assert.equal(activePage("/", staff, homepage(Role.STAFF))?.name, "Daftar Harga")
})

test("page search matches page and group names, among allowed pages only", () => {
    const admin = allowedNavigation(Role.ADMIN)
    assert.deepEqual(
        searchPages(admin, "token").map((h) => [h.page.name, h.group]),
        [["Token Vmedis", "Pengaturan"]],
    )
    assert.deepEqual(
        searchPages(admin, "  GAJI ").map((h) => h.page.name),
        ["Kalkulator Gaji", "Komponen Statis", "Komponen Tambahan", "Kasbon Karyawan", "Informasi Tambahan", "Uangkan Cuti", "Snapshot Gaji"],
    )
    assert.deepEqual(searchPages(admin, "zzz"), [])
    assert.deepEqual(searchPages(admin, "   "), [])

    const staff = allowedNavigation(Role.STAFF)
    assert.deepEqual(searchPages(staff, "Data Karyawan"), [])
})
