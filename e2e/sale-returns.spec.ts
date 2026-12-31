import { expect, test } from "@playwright/test"
import { format, subDays } from "date-fns"
import { signIn } from "./sessions"

// Sale returns (AGCOM-14): the stub returns every fifth invoice's first
// line, the tenth invoice wholly and the twentieth twice, newer ones minutes
// after the sale and older ones the next day.
const until = format(new Date(), "yyyy-MM-dd")
const from = format(subDays(new Date(), 3), "yyyy-MM-dd")

test.beforeEach(async ({ context, baseURL }) => {
    await signIn(context, baseURL!, "admin")
})

test("Daftar Penjualan: return figures, badges and the returns of an invoice", async ({ page }) => {
    await page.goto(`/sales/invoices?from=${from}&until=${until}&pageSize=100`)
    const main = page.locator("main")
    await expect(main.getByText("Penjualan Bersih", { exact: true })).toBeVisible()
    await expect(main.getByText("penjualan − retur")).toBeVisible()
    await expect(main.getByText("Diretur semua").first()).toBeVisible()
    await expect(main.getByText(/^Retur Rp/).first()).toBeVisible()

    // The invoice returned twice lists both returns and what is left.
    await main.getByRole("button", { name: /1020$/ }).click()
    const dialog = page.getByRole("dialog")
    await expect(dialog.getByRole("heading", { name: "Retur (2)" })).toBeVisible()
    await expect(dialog.getByText("Setelah retur")).toBeVisible()
    await expect(dialog.getByRole("link", { name: "Buka retur" })).toHaveCount(2)
})

test("Retur Penjualan: list, a return's detail, and back to its invoice", async ({ page }) => {
    await page.goto(`/sales/returns?from=${from}&until=${until}`)
    const main = page.locator("main")
    await expect(main.getByRole("heading", { name: "Retur Penjualan" })).toBeVisible()
    await expect(main.getByText("Total Retur", { exact: true })).toBeVisible()
    await expect(main.getByText("Dikembalikan Tunai")).toBeVisible()
    await expect(main.getByText(/dari \d+ retur/)).toBeVisible()

    const first = main.locator("tbody tr").first().getByRole("button")
    const invoiceNumber = (await first.textContent())!.trim()
    await first.click()
    const dialog = page.getByRole("dialog")
    await expect(dialog.getByRole("heading", { name: `Retur Penjualan ${invoiceNumber}` })).toBeVisible()
    await expect(dialog.getByText("Pembayaran Retur")).toBeVisible()
    await expect(dialog.getByText("Total Retur")).toBeVisible()

    await dialog.getByRole("link", { name: "Lihat faktur asal" }).click()
    await expect(page).toHaveURL(/\/sales\/invoices\?invoice=/)
    await expect(page.getByRole("dialog").getByRole("heading", { name: invoiceNumber })).toBeVisible()
})

test("Retur Penjualan: a range before returns were copied says so", async ({ page }) => {
    await page.goto("/sales/returns?from=2025-12-01&until=2026-01-31")
    await expect(page.getByText("Data retur belum lengkap")).toBeVisible()
    await expect(page.getByText("Retur penjualan baru tersedia mulai 1 Januari 2026")).toBeVisible()
})

test("Retur Penjualan: phones get one card per return", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(`/sales/returns?from=${from}&until=${until}`)
    await expect(page.locator("main li").first()).toContainText("Tgl. Jual")
})
