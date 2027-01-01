import { expect, Page, test } from "@playwright/test"
import { format, subDays } from "date-fns"
import { signIn } from "./sessions"

const until = format(new Date(), "yyyy-MM-dd")
const from = format(subDays(new Date(), 3), "yyyy-MM-dd")
const url = `/sales/invoices?from=${from}&until=${until}&pageSize=25`

test.beforeEach(async ({ context, baseURL }) => {
    await signIn(context, baseURL!, "admin")
})

const amount = (text: string) => Number(text.replace(/\D/g, ""))
const ascending = (values: number[]) => [...values].sort((a, b) => a - b)
const descending = (values: number[]) => ascending(values).reverse()

async function tableTotals(page: Page): Promise<number[]> {
    return (await page.locator("main tbody tr td:last-child").allTextContents()).map(amount)
}

test("Daftar Penjualan: the Total header sorts every page, then goes back to newest first", async ({ page }) => {
    await page.goto(`${url}&page=2`)
    const header = page.getByRole("columnheader", { name: "Total" })
    const sort = header.getByRole("button", { name: "Total" })
    await expect(page.getByText("Menampilkan 26–50 dari 60 faktur")).toBeVisible()
    await expect(header).toHaveAttribute("aria-sort", "none")

    // Largest first, from the first page.
    await sort.click()
    await expect(page).toHaveURL(/sort=total_desc/)
    await expect(page).not.toHaveURL(/[?&]page=/)
    await expect(header).toHaveAttribute("aria-sort", "descending")
    await expect.poll(async () => {
        const totals = await tableTotals(page)
        return totals.length === 25 && String(totals) === String(descending(totals))
    }).toBe(true)
    const smallestOfFirst = (await tableTotals(page)).at(-1)!

    await page.getByRole("button", { name: "Berikutnya" }).click()
    await expect(page.getByText("Menampilkan 26–50 dari 60 faktur")).toBeVisible()
    await expect(page).toHaveURL(/sort=total_desc/)
    await expect.poll(async () => Math.max(...(await tableTotals(page)))).toBeLessThanOrEqual(smallestOfFirst)

    await sort.click()
    await expect(header).toHaveAttribute("aria-sort", "ascending")
    await expect.poll(async () => {
        const totals = await tableTotals(page)
        return totals.length === 25 && String(totals) === String(ascending(totals))
    }).toBe(true)

    await sort.click()
    await expect(header).toHaveAttribute("aria-sort", "none")
    await expect(page).not.toHaveURL(/sort=/)
})

test("Daftar Penjualan: phones sort by total from a menu", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(url)
    await page.getByRole("combobox", { name: "Urutkan" }).click()
    await page.getByRole("option", { name: "Total terbesar" }).click()
    await expect(page).toHaveURL(/sort=total_desc/)
    await expect.poll(async () => {
        const totals = (await page.locator("main li button span.font-semibold").allTextContents()).map(amount)
        return totals.length === 50 && String(totals) === String(descending(totals))
    }).toBe(true)
})

test("Daftar Faktur Pembelian can't be sorted by total", async ({ page }) => {
    await page.goto(`/procurements/invoices?from=${from}&until=${until}`)
    const header = page.getByRole("columnheader", { name: "Total" })
    await expect(header).toBeVisible()
    await expect(header.getByRole("button")).toHaveCount(0)
})
