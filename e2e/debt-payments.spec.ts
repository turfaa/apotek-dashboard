import { expect, Page, test } from "@playwright/test"
import { signIn } from "./sessions"

// The stub has five unpaid invoices: two from PT SUMBER SEHAT, two from
// PT MEDIKA JAYA and one from CV FARMA MANDIRI.
test("the supplier filter counts invoices and the bar sums the selection", async ({ context, page, baseURL }) => {
    await signIn(context, baseURL!, "admin")
    await page.goto("/procurements/debt-payments")
    const suppliers = page.getByRole("group", { name: "Supplier" })
    await expect(suppliers.getByRole("button")).toHaveText([
        "Semua supplier5",
        "CV FARMA MANDIRI1",
        "PT MEDIKA JAYA2",
        "PT SUMBER SEHAT2",
    ])

    await suppliers.getByRole("button", { name: "PT MEDIKA JAYA 2" }).click()
    await expect(page.getByRole("checkbox", { name: /^Pilih INV\// })).toHaveCount(2)
    await expect(page.getByRole("checkbox", { name: /^Pilih FKT-/ })).toHaveCount(0)

    await page.getByRole("checkbox", { name: "Pilih semua faktur yang tampil" }).check()
    await expect(page.getByLabel("Faktur dipilih")).toHaveText("2 faktur · 1 supplier · 1 transferTotal Rp5.280.000,00")

    // A search changes the counts, not the list of suppliers.
    await page.getByRole("textbox", { name: "Cari faktur" }).fill("FKT")
    await expect(suppliers.getByRole("button", { name: "CV FARMA MANDIRI 0" })).toBeVisible()
    await expect(suppliers.getByRole("button", { name: "Semua supplier 2" })).toBeVisible()
})

test.describe("on a phone", () => {
    test.use({ viewport: { width: 390, height: 844 } })

    const sidewaysScroll = (page: Page) =>
        page.evaluate(() => {
            const inner = [...document.querySelectorAll("main *")]
                .filter((el) => ["auto", "scroll"].includes(getComputedStyle(el).overflowX))
                .map((el) => el.scrollWidth - el.clientWidth)
            return Math.max(document.documentElement.scrollWidth - window.innerWidth, ...inner)
        })

    test("invoices are cards with everything the row has", async ({ context, page, baseURL }) => {
        await signIn(context, baseURL!, "staff")
        // One invoice was already in an earlier file.
        await page.route("**/api/debt-payments/debts", async (route) => {
            const response = await route.fetch()
            const json = await response.json()
            json.debts.find((d: { vmedisId: number }) => d.vmedisId === 502).inEarlierFiles = [
                { fileId: 1, filename: "BIFAST_CONTOH_20261201_120000.txt", createdAt: "2026-12-01T05:00:00Z" },
            ]
            await route.fulfill({ response, json })
        })
        await page.goto("/procurements/debt-payments")

        const cards = page.locator("main li").filter({ hasText: "Kekurangan" })
        await expect(cards).toHaveCount(5)
        await expect(page.locator("main table").filter({ visible: true })).toHaveCount(0)
        const card = cards.filter({ hasText: "FKT-2611-0057" })
        for (const text of ["PT SUMBER SEHAT", "PO PO-0102", "Rp675.500,50", "Rp875.500,50", "Rp200.000,00"]) {
            await expect(card).toContainText(text)
        }
        await expect(card).toContainText(/Sudah ada di BIFAST_CONTOH_20261201_120000\.txt \(.*\) · cek Vmedis/)
        await expect(page.getByText(/^Sudah ada di/).filter({ visible: true })).toHaveCount(1)

        // The totals of the invoices on screen.
        await expect(page.getByText("5 faktur · 3 supplier").filter({ visible: true })).toBeVisible()
        await expect(page.getByText("Total Kekurangan").locator("..")).toContainText("Rp7.845.500,50")
        expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)

        // A tap anywhere on the card selects it, so the target is the card.
        await card.getByText("Nilai Hutang").click()
        await expect(card.getByRole("checkbox", { name: "Pilih FKT-2611-0057" })).toBeChecked()
        expect((await card.locator("label").boundingBox())!.height).toBeGreaterThanOrEqual(44)

        const all = page.getByRole("checkbox", { name: "Pilih semua faktur yang tampil" })
        await expect(all).toHaveAttribute("aria-checked", "mixed")
        expect((await page.locator("label[for=debt-card-all]").boundingBox())!.height).toBeGreaterThanOrEqual(44)
        await all.click()
        await expect(all).toBeChecked()
        await expect(page.getByLabel("Faktur dipilih")).toHaveText("5 faktur · 3 supplier · 3 transferTotal Rp7.845.500,50")
        await all.click()
        await expect(page.getByText("Belum ada faktur dipilih.")).toBeVisible()

        await page.getByRole("textbox", { name: "Cari faktur" }).fill("zzz")
        await expect(page.getByText("Tidak ada faktur yang cocok").filter({ visible: true })).toBeVisible()
    })

    test("the review step fits, also with a manual transfer", async ({ context, page, baseURL }) => {
        await signIn(context, baseURL!, "staff")
        await page.goto("/procurements/debt-payments")
        await page.getByRole("checkbox", { name: "Pilih semua faktur yang tampil" }).click()
        await page.getByRole("button", { name: "Lanjut: Tinjau transfer" }).click()
        await expect(page.getByRole("heading", { name: "Tinjau Transfer" })).toBeVisible()
        await page.getByRole("button", { name: "Tambah transfer manual" }).click()
        await expect(page.getByRole("region", { name: /^Transfer \d/ })).toHaveCount(4)
        expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)

        // Nothing sticks out of the screen inside a card either.
        const outside = await page.evaluate(
            () =>
                [...document.querySelectorAll("main button, main input, main p")].filter((el) => {
                    const box = el.getBoundingClientRect()
                    return box.width > 0 && (box.left < 0 || box.right > window.innerWidth)
                }).length,
        )
        expect(outside).toBe(0)
        await expect(page.getByRole("button", { name: "Unduh File Transfer OCBC (.txt)" })).toBeVisible()
    })
})
