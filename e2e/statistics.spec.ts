import { expect, test } from "@playwright/test"
import { signIn } from "./sessions"

// The stub's sales today: 117 sales worth Rp 5.595.000, hourly
// from 07.00 to 19.00, with nothing at 18.00 and empty pulls before and after.
test("Ringkasan: the tiles pick what the chart shows", async ({ context, page, baseURL }) => {
    await signIn(context, baseURL!, "admin")
    await page.goto("/statistics")

    const amount = page.getByRole("button", { name: /Nominal penjualan/ })
    const count = page.getByRole("button", { name: /Banyak penjualan/ })
    await expect(amount).toHaveAttribute("aria-pressed", "true")
    await expect(amount).toContainText("Rp5.595.000,00")
    await expect(count).toContainText("117")

    const chart = page.getByRole("img", { name: /per jam/ })
    // 12.00 and 13.00 sold the same; both bars stay.
    await expect(chart).toHaveAttribute("aria-label", /12\.00 Rp390\.000,00, 13\.00 Rp390\.000,00/)
    // It starts and ends on an hour with sales; the quiet hour between stays.
    await expect(chart).toHaveAttribute(
        "aria-label",
        /^Nominal penjualan per jam: 07\.00 .*17\.00 Rp300\.000,00, 18\.00 Rp0,00, 19\.00 Rp170\.000,00$/,
    )

    await count.click()
    await expect(count).toHaveAttribute("aria-pressed", "true")
    await expect(amount).toHaveAttribute("aria-pressed", "false")
    await expect(page.getByRole("img", { name: /^Banyak penjualan per jam: 07\.00 4, .*18\.00 0, 19\.00 4$/ })).toBeVisible()
    await page.getByRole("button", { name: /Rata-rata per penjualan/ }).click()
    await expect(page.getByRole("img", { name: /^Rata-rata per penjualan per jam: 07\.00 .*19\.00 [^,]+,\d+$/ })).toBeVisible()

    await expect(page.getByRole("heading", { name: "Statistik harian" })).toBeVisible()
})

test("Ringkasan fits a phone", async ({ context, page, baseURL }) => {
    await signIn(context, baseURL!, "admin")
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto("/statistics")
    await expect(page.getByRole("img", { name: /per jam/ })).toBeVisible()
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow).toBeLessThanOrEqual(0)
})

// The stub's returns today: Rp45.000 at 10.00 and Rp20.000 at 18.00, an hour
// without sales.
test("Ringkasan: Penjualan bersih takes off the returns made", async ({ context, page, baseURL }) => {
    await signIn(context, baseURL!, "admin")
    await page.goto("/statistics")

    const net = page.getByRole("button", { name: /Penjualan bersih/ })
    await expect(net).toHaveAttribute("aria-pressed", "false")
    await expect(net).toContainText("Rp5.530.000,00")
    await expect(net).toContainText("Retur Rp65.000,00")

    await net.click()
    // A return in an hour without sales goes below zero.
    await expect(page.getByRole("img", { name: /^Penjualan bersih per jam: .*18\.00 \(Rp20\.000,00\), 19\.00 Rp170\.000,00$/ })).toBeVisible()

    const table = page.locator("table").filter({ hasText: "Penjualan bersih" })
    await expect(table.locator("tfoot")).toContainText("(Rp65.000,00)")
    await expect(table.locator("tfoot")).toContainText("Rp5.530.000,00")
})

test("Ringkasan: before 2026, returns and net sales are unknown", async ({ context, page, baseURL }) => {
    await signIn(context, baseURL!, "admin")
    await page.goto("/statistics?from=2025-12-30&until=2025-12-31")

    const net = page.getByRole("button", { name: /Penjualan bersih/ })
    await expect(net).toContainText("—")
    await net.click()
    await expect(page.getByText("Data retur penjualan baru ada sejak 1 Januari 2026.")).toBeVisible()
    await expect(page.getByRole("button", { name: /Nominal penjualan/ })).not.toContainText("—")
})
