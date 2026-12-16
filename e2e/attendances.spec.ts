import { expect, test } from "@playwright/test"
import { signIn } from "./sessions"

test("Kehadiran opens on this month with today marked and the totals in view", async ({ context, page, baseURL }) => {
    await signIn(context, baseURL!, "admin")
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto("/attendances")

    const month = new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric" }).format(new Date())
    await expect(page.locator("main").getByRole("button", { name: month })).toBeVisible()

    const today = page.locator('td[aria-current="date"]')
    await expect(today).toHaveCount(1)
    await expect(today).toContainText("Hari ini")

    const footer = page.locator("main tfoot")
    await expect(footer).toContainText("Ringkasan Bulanan")
    await expect(footer).toHaveCSS("position", "sticky")
    await expect(footer).toBeInViewport()
})

test("Kehadiran fits a phone", async ({ context, page, baseURL }) => {
    await signIn(context, baseURL!, "admin")
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto("/attendances")
    await expect(page.locator('td[aria-current="date"]')).toHaveCount(1)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow).toBeLessThanOrEqual(0)
})
