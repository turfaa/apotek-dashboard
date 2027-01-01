import { expect, test } from "@playwright/test"
import { signIn } from "./sessions"

// The list pages (FR-21, NFR-6): usable at 390 px without sideways
// scrolling, with rows as cards on phones.
const listPages = [
    "/sales/invoices",
    "/sales/returns",
    "/procurements/invoices",
    "/sold-drugs",
    "/shifts",
    "/procurements/by-supplier",
    "/procurements/purchase-orders",
    "/procurements/debt-payments/history",
    "/stock-opnames/list",
    "/stock-opnames/drugs-to-stock-opname",
]

test.beforeEach(async ({ context, baseURL }) => {
    await signIn(context, baseURL!, "admin")
})

for (const path of listPages) {
    test(`${path} fits a phone`, async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 })
        await page.goto(path)
        await expect(page.locator("main h1")).toBeVisible()
        await page.waitForLoadState("networkidle")
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
        expect(overflow).toBeLessThanOrEqual(0)
    })
}

test("Obat Terjual: cards on phones, a table on desktop, both with the total", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto("/sold-drugs")
    const card = page.locator("main li").filter({ hasText: "Paracetamol 500 mg" })
    await expect(card).toBeVisible()
    await expect(card).toContainText("Rp50.000,00")
    await expect(card).toContainText("Kimia Farma")
    await expect(page.locator("main table").filter({ visible: true })).toHaveCount(0)
    await expect(page.getByText("Total", { exact: true }).filter({ visible: true })).toBeVisible()

    await page.setViewportSize({ width: 1280, height: 900 })
    const table = page.locator("main table").filter({ visible: true })
    await expect(table.locator("th")).toHaveText([
        "No",
        "Nama Obat",
        "Pabrik",
        "Terjual",
        "Total Harga",
        "Retur",
        "Nilai Retur",
        "Total Bersih",
    ])
    await expect(table.locator("tfoot")).toContainText("Rp300.000,00")
    // The stub's first drug was returned once, for Rp20.000.
    await expect(table.locator("tfoot")).toContainText("(Rp20.000,00)")
    await expect(table.locator("tfoot")).toContainText("Rp280.000,00")
    await expect(table.locator("tbody tr").filter({ hasText: "Paracetamol 500 mg" })).toContainText("1 Kali")
})

test("Obat Terjual: returns are — before 2026, whose returns aren't known", async ({ page }) => {
    await page.goto("/sold-drugs?from=2025-12-01&until=2025-12-31")
    const table = page.locator("main table").filter({ visible: true })
    await expect(table.locator("tfoot td").last()).toHaveText("—")
})

test("Obat Terjual: a search with no match says so", async ({ page }) => {
    await page.goto("/sold-drugs")
    await page.getByRole("textbox", { name: "Cari obat" }).fill("zzzz")
    await expect(page.getByText("Tidak ada obat yang cocok").filter({ visible: true })).toBeVisible()
})

test("Laporan Stok Opname: phone cards list every total", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto("/stock-opnames/list")
    const totals = page.locator("main").getByText("Selisih Harga Jual").filter({ visible: true })
    await expect(totals.first()).toBeVisible()
    await expect(page.locator("main li").filter({ hasText: "Paracetamol 500 mg" })).toContainText("10 Strip -> 9 Strip [B001]")
})

test("Riwayat Surat Pesanan: filters sit behind Filter on phones", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto("/procurements/purchase-orders")
    const filter = page.getByRole("button", { name: "Filter", exact: true })
    await expect(page.getByLabel("Template")).toBeHidden()
    await filter.click()
    await expect(filter).toHaveAttribute("aria-expanded", "true")
    await expect(page.getByLabel("Template")).toBeVisible()

    await page.setViewportSize({ width: 1280, height: 900 })
    await expect(filter).toBeHidden()
    await expect(page.getByLabel("Template")).toBeVisible()
})

test("Riwayat File: one link back, and an empty state with a next step", async ({ page }) => {
    await page.goto("/procurements/debt-payments/history")
    await expect(page.locator("main").getByRole("link", { name: "Pembayaran Hutang", exact: true })).toHaveCount(1)
    await expect(page.getByText("Belum ada file yang dibuat")).toBeVisible()
    await expect(page.getByRole("link", { name: "Buka Pembayaran Hutang" })).toHaveAttribute("href", "/procurements/debt-payments")
})

test("Harus Stok Opname: both tabs fit a phone", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto("/stock-opnames/drugs-to-stock-opname")
    const tabs = page.getByRole("tablist")
    await expect(tabs.getByRole("tab")).toHaveText(["Dari Penjualan", "Semua Obat"])
    const hidden = await tabs.evaluate((el) => el.parentElement!.scrollWidth - el.parentElement!.clientWidth)
    expect(hidden).toBe(0)
})
