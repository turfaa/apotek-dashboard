import { expect, Page, test } from "@playwright/test"
import { signIn, TestRole } from "./sessions"

// The backend decides which prices and details each role gets; the page must
// show exactly those (the stub answers like drug/handler_v2.go). Paracetamol's
// box in the stub costs Rp 50.000 normal, Rp 48.000 discount, Rp 46.000
// prescription.
interface Sees {
    columns: string[]
    hidden: string[]
    details: boolean
}

const noDiscount = ["Harga Diskon", "Harga Resep", "Rp 48.000", "Rp 46.000", "Stok Minimum"]

const cases: [TestRole, Sees][] = [
    ["admin", { columns: ["Harga Normal", "Harga Diskon", "Harga Resep"], hidden: [], details: true }],
    ["staff", { columns: ["Harga Normal", "Harga Diskon", "Harga Resep"], hidden: [], details: true }],
    ["reseller", { columns: ["Harga Normal", "Harga Diskon"], hidden: ["Harga Resep", "Rp 46.000", "Stok Minimum"], details: false }],
    ["guest", { columns: [], hidden: noDiscount, details: false }],
    ["signed-out", { columns: [], hidden: noDiscount, details: false }],
]

async function noLeak(page: Page, hidden: string[]): Promise<void> {
    // The whole document, including React's data payload, not just what shows.
    const html = await page.content()
    for (const text of hidden) {
        expect(html, `${text} must not reach this role`).not.toContain(text)
    }
}

for (const [role, sees] of cases) {
    test(`Daftar Harga as ${role}`, async ({ context, page, baseURL }) => {
        await signIn(context, baseURL!, role)
        await page.clock.install()
        await page.setViewportSize({ width: 1280, height: 900 })
        await page.goto("/price-list")
        const main = page.locator("main")
        // The table and the phone cards are both in the page; CSS shows one.
        const shown = (text: string | RegExp) => main.getByText(text).filter({ visible: true })

        await expect(shown("Paracetamol 500 mg")).toBeVisible()
        await expect(shown("Rp 50.000").first()).toBeVisible()
        await expect(shown("Stok habis")).toBeVisible()

        const headers = main.getByRole("columnheader")
        if (sees.columns.length > 1) {
            for (const column of sees.columns) {
                await expect(headers.filter({ hasText: column })).toHaveCount(1)
            }
        } else {
            // One price: no table, prices sit next to the names.
            await expect(headers).toHaveCount(0)
        }

        await expect(shown("Stok Minimum: 10 Strip")).toHaveCount(sees.details ? 1 : 0)
        await expect(
            main.getByRole("button", { name: /^Harga pembelian terakhir/ }).filter({ visible: true }),
        ).toHaveCount(sees.details ? 4 : 0)
        await noLeak(page, sees.hidden)

        // The 10-second refresh asks for the same format and keeps the rows.
        const refresh = page.waitForResponse((r) => r.url().endsWith("/api/drugs?format=columns"))
        await page.clock.runFor(11_000)
        expect((await refresh).ok()).toBe(true)
        await expect(shown("Paracetamol 500 mg")).toBeVisible()
        await noLeak(page, sees.hidden)
    })
}

test("Daftar Harga on a phone: cards, no sideways scrolling", async ({ context, page, baseURL }) => {
    await signIn(context, baseURL!, "staff")
    await page.setViewportSize({ width: 390, height: 800 })
    await page.goto("/price-list")
    const card = page.locator("main li").filter({ hasText: "Paracetamol 500 mg" })
    await expect(card).toBeVisible()
    await expect(card.getByText("Harga Resep").first()).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})

test("Daftar Harga search: no match says what to do", async ({ page }) => {
    await page.goto("/price-list?query=Zzzzz")
    await expect(page.getByText("Obat tidak ditemukan.")).toBeVisible()
    await expect(page.locator("main").getByRole("link", { name: /WhatsApp/ })).toHaveCount(2)
})

for (const [name, path] of [
    ["Harga pembelian terakhir", "procurements"],
    ["Harga penjualan terakhir", "sales"],
]) {
    test(`${name} on a phone: fits the screen, scrolls and closes`, async ({ context, page, baseURL }) => {
        // More than a screenful of cards.
        await page.route(new RegExp(`/api/.*${path}`), (route) =>
            route.fulfill({
                json: {
                    header: ["Tanggal", "Nomor Faktur", "Jumlah", "Harga Satuan", "Supplier"],
                    rows: Array.from({ length: 5 }, (_, i) => ({
                        id: String(i),
                        columns: [`2026-08-0${i + 1}`, `E26080670${i}`, "1 Box", "Rp 82.797 / Box", "PT. Contoh Supplier Farmasi Sejahtera Indonesia"],
                    })),
                },
            }),
        )
        await signIn(context, baseURL!, "staff")
        await page.setViewportSize({ width: 390, height: 660 })
        await page.goto("/price-list")
        await page.getByRole("button", { name: `${name}: Paracetamol 500 mg` }).filter({ visible: true }).click()

        const dialog = page.getByRole("dialog")
        const last = dialog.getByText("2026-08-05").filter({ visible: true })
        await expect(last).toBeAttached()
        const close = dialog.getByRole("button", { name: "Close" })
        await expect(dialog.getByRole("heading")).toBeInViewport({ ratio: 1 })
        await expect(close).toBeInViewport({ ratio: 1 })

        // The rows scroll under the title; the way out stays on screen.
        await last.hover()
        await page.mouse.wheel(0, 3000)
        await expect(last).toBeInViewport({ ratio: 1 })
        await expect(close).toBeInViewport({ ratio: 1 })
        await expect(dialog.getByRole("link", { name: "Lihat lebih banyak" })).toBeInViewport({ ratio: 1 })

        await close.click()
        await expect(dialog).toBeHidden()
    })
}
