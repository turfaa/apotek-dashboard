import { expect, Page, test } from "@playwright/test"
import { signIn } from "./sessions"

// The stub recommends three drugs: one from PT Medika Jaya, one from
// PT Sumber Sehat and one with no supplier.
async function open(page: Page, width = 1280): Promise<void> {
    await page.setViewportSize({ width, height: 900 })
    await page.goto("/procurements/purchase-order")
    await page.getByRole("button", { name: "Muat ulang" }).click()
    await expect(page.getByRole("button", { name: "Buat Surat Pesanan (3)" })).toBeEnabled()
}

const supplierButton = (page: Page, name: string) =>
    page.getByRole("group", { name: "Supplier" }).getByRole("button", { name })

test.beforeEach(async ({ context, baseURL }) => {
    await signIn(context, baseURL!, "admin")
})

test("the supplier filter narrows the rows and the letter, and stays in the URL", async ({ page }) => {
    await open(page)
    await expect(supplierButton(page, "Semua supplier 3")).toHaveAttribute("aria-pressed", "true")
    await expect(supplierButton(page, "Tanpa supplier 1")).toBeVisible()

    await supplierButton(page, "PT Medika Jaya 1").click()
    await expect(page).toHaveURL(/supplier=PT\+Medika\+Jaya/)
    const table = page.locator("table").filter({ visible: true })
    await expect(table.getByRole("textbox", { name: /^Nama obat/ })).toHaveCount(1)
    await expect(table.getByRole("textbox", { name: "Nama obat Amoxicillin 500 mg" })).toBeVisible()

    await page.getByRole("button", { name: "Buat Surat Pesanan (1)" }).click()
    await expect(page.getByRole("dialog").getByText("1 obat yang sedang ditampilkan")).toBeVisible()
    await page.keyboard.press("Escape")

    await page.reload()
    await expect(supplierButton(page, "PT Medika Jaya 1")).toHaveAttribute("aria-pressed", "true")
    await expect(page.getByRole("button", { name: "Buat Surat Pesanan (1)" })).toBeVisible()

    await supplierButton(page, "Tanpa supplier 1").click()
    await expect(page.locator("table").filter({ visible: true }).getByRole("textbox", { name: "Nama obat Minyak Kayu Putih 60 ml" })).toBeVisible()
})

test("a search that hides every row says how to get them back", async ({ page }) => {
    await open(page)
    await page.getByRole("textbox", { name: "Cari obat atau pabrik" }).fill("zzz")
    await expect(page.getByText("Tidak ada obat yang cocok. Ubah pencarian atau pilih supplier lain.")).toBeVisible()
    await expect(page.getByRole("button", { name: "Buat Surat Pesanan (0)" })).toBeDisabled()
})

test("more than six suppliers get a searchable list", async ({ page }) => {
    await open(page)
    const search = page.getByRole("textbox", { name: "Cari obat atau pabrik" })
    // Tambah Obat takes the search, title-cased, as the new row's supplier.
    for (const name of ["Alfa", "Beta", "Gamma", "Delta"]) {
        await search.fill(`PT ${name}`)
        await page.getByRole("button", { name: "Tambah Obat" }).click()
    }
    await search.fill("")
    await expect(page.getByRole("button", { name: "Buat Surat Pesanan (7)" })).toBeVisible()

    const combobox = page.getByRole("combobox", { name: "Supplier" })
    await expect(combobox).toHaveText("Semua supplier (7)")
    await combobox.click()
    await page.getByPlaceholder("Cari supplier...").fill("gam")
    await page.getByRole("option", { name: "Pt Gamma 1" }).click()
    await expect(combobox).toHaveText("Pt Gamma (1)")
    await expect(page.getByRole("button", { name: "Buat Surat Pesanan (1)" })).toBeVisible()
})

test("clicking a column header hides the column until shown again", async ({ page }) => {
    await open(page)
    const table = page.locator("table").filter({ visible: true })
    await expect(table.locator("th")).toHaveText(["No.", "Obat", "Stok", "Alternatif", "Jumlah", "Supplier", "Hapus"])

    await table.getByRole("button", { name: "Sembunyikan kolom Stok" }).click()
    await table.getByRole("button", { name: "Sembunyikan kolom Alternatif" }).click()
    await expect(table.locator("th")).toHaveText(["No.", "Obat", "Jumlah", "Supplier", "Hapus"])
    await expect(table.getByText("min. 5 Strip")).toHaveCount(0)
    await expect(page.getByText("Kolom disembunyikan: Stok, Alternatif")).toBeVisible()

    await page.getByRole("button", { name: "Tampilkan semua kolom" }).click()
    await expect(table.locator("th")).toHaveText(["No.", "Obat", "Stok", "Alternatif", "Jumlah", "Supplier", "Hapus"])
})

test("phones get cards that fit the screen", async ({ page }) => {
    await open(page, 390)
    const cards = page.locator("main ol > li").filter({ visible: true })
    await expect(cards).toHaveCount(3)
    await expect(cards.first().getByLabel("Jumlah")).toHaveValue("2 Box")
    await expect(cards.first().getByRole("button", { name: "Hapus Amoxicillin 500 mg" })).toBeVisible()
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow).toBeLessThanOrEqual(0)
})

test("the printout keeps No., Nama Obat and Jumlah, for the chosen supplier", async ({ page }) => {
    await open(page)
    await supplierButton(page, "PT Sumber Sehat 1").click()
    // What is on screen at the moment the page prints.
    await page.addInitScript(() => {
        const w = window as typeof window & { printed?: unknown }
        w.print = () => {
            const main = document.querySelector("main")!
            w.printed = {
                heading: main.querySelector("h1")?.textContent,
                recipient: main.querySelector("header p")?.textContent,
                columns: [...main.querySelectorAll("th")].map((th) => th.textContent),
                rows: [...main.querySelectorAll("tbody tr")].map((tr) =>
                    [...tr.querySelectorAll("td")].map((td) => td.textContent),
                ),
                inputs: main.querySelectorAll("table input").length,
            }
        }
    })
    await page.goto("/procurements/purchase-order?supplier=PT+Sumber+Sehat&print=true")
    const printed = await page.waitForFunction(() => (window as typeof window & { printed?: unknown }).printed)
    const value = (await printed.jsonValue()) as Record<string, unknown>
    expect(value.heading).toContain("Pesanan Apotek Aulia Farma")
    expect(value.recipient).toBe("Kepada: PT Sumber Sehat")
    expect(value.columns).toEqual(["No.", "Nama Obat", "Jumlah"])
    expect(value.rows).toEqual([["1", "Paracetamol 500 mg", "2 Box"]])
    expect(value.inputs).toBe(0)
})
