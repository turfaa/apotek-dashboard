import { expect, test } from "@playwright/test"
import { signIn } from "./sessions"

// The stub's sales today: 117 sales worth Rp 5.595.000, hourly from 07.00.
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

    await count.click()
    await expect(count).toHaveAttribute("aria-pressed", "true")
    await expect(amount).toHaveAttribute("aria-pressed", "false")
    await expect(page.getByRole("img", { name: /^Banyak penjualan per jam/ })).toBeVisible()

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
