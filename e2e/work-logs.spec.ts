import { expect, Locator, Page, test } from "@playwright/test"
import { signIn } from "./sessions"

// Laporan Pekerjaan (FR-30, FR-31). The stub's January 2025 has three fixed
// entries: two on the 14th and one on the 15th (Jakarta time). New entries
// are dated today, so they don't change these counts.
const JANUARY = "/works/logs?from=2025-01-01&until=2025-01-31"

const tile = (page: Page, name: string) =>
    page.getByRole("group", { name: "Jenis pekerjaan" }).getByRole("button", { name })
const rows = (page: Page) => page.locator("main section > ul > li")
const form = (page: Page) => page.getByRole("dialog", { name: "Tambah laporan" })

async function sidewaysScroll(page: Page): Promise<number> {
    return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
}

async function openForm(page: Page): Promise<Locator> {
    await page.getByRole("button", { name: "Tambah laporan" }).click()
    await expect(form(page)).toBeVisible()
    return form(page)
}

async function fill(dialog: Locator, patient: string): Promise<void> {
    await dialog.getByRole("button", { name: "Budi" }).click()
    await dialog.getByLabel("Nama pasien").fill(patient)
    await dialog.getByRole("checkbox", { name: "Racik obat" }).click()
    await dialog.getByLabel("Hasil Racik obat").fill("5")
}

test.beforeEach(async ({ context, baseURL }) => {
    await signIn(context, baseURL!, "staff")
})

test("the counts are pieces of work, and clicking one filters the list", async ({ page }) => {
    await page.goto(JANUARY)
    await expect(page.getByText("3 catatan pada rentang ini.")).toBeVisible()
    await expect(page.getByRole("group", { name: "Jenis pekerjaan" }).getByRole("button")).toHaveText([
        "Racik obat3",
        "Konsultasi2",
        "Antar obat0",
    ])

    await tile(page, "Konsultasi").click()
    await expect(tile(page, "Konsultasi")).toHaveAttribute("aria-pressed", "true")
    await expect(rows(page)).toHaveCount(2)
    await expect(page.getByText("Pasien Pagi")).toHaveCount(0)

    await tile(page, "Konsultasi").click()
    await expect(rows(page)).toHaveCount(3)

    await tile(page, "Antar obat").click()
    await expect(page.getByText("Tidak ada catatan yang cocok.")).toBeVisible()
    await page.getByRole("button", { name: "Reset filter" }).click()
    await expect(rows(page)).toHaveCount(3)
})

test("Per hari: a heading per day, newest first, with time, work and actions", async ({ page }) => {
    await page.goto(JANUARY)
    await expect(page.locator("main h2")).toHaveText(["Rabu 15 Jan 20251 catatan", "Selasa 14 Jan 20252 catatan"])
    await expect(rows(page)).toContainText([/Pasien Malam/, /Pasien Siang/, /Pasien Pagi/])
    await expect(rows(page).locator("time")).toHaveText(["00.30", "13.30", "08.12"])

    const row = rows(page).filter({ hasText: "Pasien Pagi" })
    await expect(row).toContainText("Andi")
    // The same work twice in one entry.
    await expect(row.locator("li")).toHaveText(["Racik obat 12 racikan", "Racik obat 15 racikan"])
    await expect(row.getByRole("link", { name: "Cetak untuk pasien Pasien Pagi" })).toHaveAttribute("href", /^\/api\/work-logs\/\d+\/for-patient$/)

    // Deleting still asks who deletes.
    await row.getByRole("button", { name: "Hapus laporan Pasien Pagi" }).click()
    const dialog = page.getByRole("dialog")
    await expect(dialog).toContainText("Pilih karyawan yang menghapus")
    await expect(dialog.getByRole("button", { name: "Hapus" })).toBeDisabled()
})

test("search by patient or result, and filter by employee", async ({ page }) => {
    await page.goto(JANUARY)
    const search = page.getByRole("textbox", { name: "Cari pasien atau hasil" })
    await search.fill("siang")
    await expect(rows(page)).toHaveCount(1)
    await search.fill("15")
    await expect(rows(page)).toContainText([/Pasien Pagi/])
    // A patient's name must not end up in the address.
    expect(page.url()).not.toContain("15&")
    expect(new URL(page.url()).search).toBe("?from=2025-01-01&until=2025-01-31")
    await search.fill("")

    await page.getByRole("combobox", { name: "Karyawan" }).click()
    await page.getByRole("option", { name: "Andi" }).click()
    await expect(rows(page)).toHaveCount(2)

    await search.fill("zzz")
    await expect(page.getByText("Tidak ada catatan yang cocok.")).toBeVisible()
    await page.getByRole("button", { name: "Reset filter" }).click()
    await expect(search).toHaveValue("")
    await expect(rows(page)).toHaveCount(3)
})

test("Per karyawan: entries, work, total and Kompensasi; Lihat opens the entries", async ({ page }) => {
    await page.goto(JANUARY)
    await page.getByRole("button", { name: "Per karyawan" }).click()
    const table = page.locator("main table").filter({ visible: true })
    await expect(table.locator("th")).toHaveText([
        "Karyawan", "Catatan", "Racik obat", "Konsultasi", "Antar obat", "Total kerja", "Kompensasi",
    ])
    await expect(table.locator("tbody tr").first().locator("td")).toHaveText(["Andi", "2", "3", "1", "–", "4", "Rp4.500,00", "Lihat"])
    await expect(table.locator("tbody tr").nth(1).locator("td")).toHaveText(["Budi", "1", "–", "1", "–", "1", "Rp1.500,00", "Lihat"])
    await expect(table.locator("tfoot td")).toHaveText(["Total", "3", "3", "2", "0", "5", "Rp6.000,00", ""])

    await table.getByRole("button", { name: "Lihat catatan Andi" }).click()
    await expect(page.getByRole("button", { name: "Per hari" })).toHaveAttribute("aria-pressed", "true")
    await expect(page.getByRole("combobox", { name: "Karyawan" })).toHaveText("Andi")
    await expect(rows(page)).toHaveCount(2)
})

test("a period without entries says so", async ({ page }) => {
    await page.goto("/works/logs?from=2024-01-01&until=2024-01-31")
    await expect(page.getByText("Belum ada laporan pekerjaan pada rentang ini")).toBeVisible()
})

test("the form says what is missing, and nobody is preselected", async ({ page }) => {
    await page.goto(JANUARY)
    const dialog = await openForm(page)
    const status = dialog.getByRole("status")
    const save = dialog.getByRole("button", { name: "Simpan", exact: true })

    // Active employees only.
    const people = dialog.getByRole("group", { name: "Siapa yang mengerjakan?" }).getByRole("button")
    await expect(people).toHaveText(["Andi", "Budi", "Citra"])
    await expect(dialog.locator("[aria-pressed=true]")).toHaveCount(0)

    await expect(status).toHaveText("Pilih karyawan.")
    await expect(save).toBeDisabled()
    await people.nth(1).click()
    await expect(status).toHaveText("Isi nama pasien.")
    await dialog.getByLabel("Nama pasien").fill("a".repeat(101))
    await expect(status).toHaveText("Nama pasien maksimal 100 huruf, sekarang 101.")
    await dialog.getByLabel("Nama pasien").fill("Pasien Baru")
    await expect(status).toHaveText("Pilih minimal satu pekerjaan.")
    await dialog.getByRole("checkbox", { name: "Konsultasi" }).click()
    await expect(status).toHaveText("Isi hasil pekerjaan yang dipilih.")
    await expect(dialog.getByLabel("Hasil Konsultasi")).toBeFocused()
    await expect(dialog.getByText("pasien", { exact: true })).toBeVisible()
    await page.keyboard.type("1")
    await expect(status).toHaveText("")
    await expect(save).toBeEnabled()

    // A stray click outside keeps a filled form; Batal clears it.
    await page.mouse.click(20, 400)
    await expect(dialog).toBeVisible()
    await dialog.getByRole("button", { name: "Batal" }).click()
    await expect(dialog).toBeHidden()
    await expect(page.getByRole("button", { name: "Tambah laporan" })).toBeFocused()
    await openForm(page)
    await expect(dialog.locator("[aria-pressed=true]")).toHaveCount(0)
    await expect(dialog.getByLabel("Nama pasien")).toHaveValue("")
})

test("the same work twice in one entry is saved as two, and shows in the list", async ({ page }) => {
    const patient = `Dua ${Date.now() % 1e9}`
    await page.goto("/works/logs")
    const dialog = await openForm(page)
    await fill(dialog, patient)
    const more = dialog.getByRole("button", { name: "Tambah Racik obat lagi" })
    await more.click()
    await dialog.getByLabel("Hasil Racik obat ke-2").fill("6")
    await more.click()
    await expect(dialog.getByRole("status")).toHaveText("Isi hasil pekerjaan yang dipilih.")
    await dialog.getByRole("button", { name: "Hapus Racik obat ke-3" }).click()
    // Ticked and unticked again: not saved.
    await dialog.getByRole("checkbox", { name: "Antar obat" }).click()
    await dialog.getByRole("checkbox", { name: "Antar obat" }).click()

    const request = page.waitForRequest((r) => r.method() === "POST" && r.url().endsWith("/api/work-logs"))
    await dialog.getByRole("button", { name: "Simpan", exact: true }).click()
    expect((await request).postDataJSON()).toEqual({
        employeeID: 2,
        patientName: patient,
        units: [
            { workTypeID: 1, workOutcome: "5" },
            { workTypeID: 1, workOutcome: "6" },
        ],
    })
    await expect(dialog).toBeHidden()
    const row = rows(page).filter({ hasText: patient })
    await expect(row.locator("li")).toHaveText(["Racik obat 5 racikan", "Racik obat 6 racikan"])
    await expect(page.locator("main section").filter({ hasText: patient }).locator("h2")).toContainText("Hari ini, ")
})

test("a 100-character name saves and wraps in the list", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    const patient = `Panjang ${Date.now() % 1e9} `.padEnd(100, "Namapasienpanjang")
    await page.goto("/works/logs")
    const dialog = await openForm(page)
    await fill(dialog, patient)
    await dialog.getByRole("button", { name: "Simpan", exact: true }).click()
    await expect(dialog).toBeHidden()
    await expect(rows(page).filter({ hasText: patient })).toBeVisible()
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
})

test("Simpan & cetak opens the patient's printout", async ({ page, context }) => {
    await page.goto(JANUARY)
    const dialog = await openForm(page)
    await fill(dialog, "Pasien Cetak")
    const opened = context.waitForEvent("page")
    await dialog.getByRole("button", { name: "Simpan & cetak" }).click()
    const printout = await opened
    await printout.waitForURL(/\/api\/work-logs\/\d+\/for-patient$/)
    await expect(printout.getByRole("heading")).toContainText("Laporan pekerjaan")
    await expect(dialog).toBeHidden()
})

test("when the printout is blocked, the entry is saved and can still be printed", async ({ page, context }) => {
    await page.goto(JANUARY)
    await page.evaluate(() => {
        const open = window.open.bind(window)
        // Like a pop-up blocker: the first one is refused.
        window.open = () => {
            window.open = open
            return null
        }
    })
    const dialog = await openForm(page)
    await fill(dialog, "Pasien Blokir")
    await dialog.getByRole("button", { name: "Simpan & cetak" }).click()
    await expect(dialog).toBeHidden()
    const opened = context.waitForEvent("page")
    await page.getByRole("button", { name: "Buka cetak" }).click()
    await (await opened).waitForURL(/\/for-patient$/)
})

test("a failed save keeps the form and closes the print tab", async ({ page, context }) => {
    await page.route("**/api/work-logs", (route) => route.fulfill({ status: 500, json: { message: "no" } }))
    await page.goto(JANUARY)
    const dialog = await openForm(page)
    await fill(dialog, "Pasien Gagal")
    await dialog.getByRole("button", { name: "Simpan & cetak" }).click()
    await expect(dialog.getByRole("status")).toHaveText("Gagal menyimpan. Isian masih ada; coba lagi.")
    await expect.poll(() => context.pages().length).toBe(1)
    await expect(dialog.getByRole("button", { name: "Budi" })).toHaveAttribute("aria-pressed", "true")
    await expect(dialog.getByLabel("Nama pasien")).toHaveValue("Pasien Gagal")
    await expect(dialog.getByLabel("Hasil Racik obat")).toHaveValue("5")

    await page.unroute("**/api/work-logs")
    await dialog.getByRole("button", { name: "Simpan", exact: true }).click()
    await expect(dialog).toBeHidden()
})

test("a double click saves once, and the form can't close while saving", async ({ page }) => {
    let saves = 0
    let finish = () => {}
    const held = new Promise<void>((resolve) => (finish = resolve))
    await page.route("**/api/work-logs", async (route) => {
        saves++
        await held
        await route.fulfill({ json: { id: 1 } })
    })
    await page.goto(JANUARY)
    const dialog = await openForm(page)
    await fill(dialog, "Pasien Ganda")
    await dialog.getByRole("button", { name: "Simpan", exact: true }).evaluate((el: HTMLButtonElement) => {
        el.click()
        el.click()
    })
    await expect(dialog.getByRole("status")).toHaveText("Menyimpan…")
    await page.keyboard.press("Escape")
    await expect(dialog).toBeVisible()
    finish()
    await expect(dialog).toBeHidden()
    expect(saves).toBe(1)
})

test.describe("on a phone", () => {
    test.use({ viewport: { width: 390, height: 844 } })

    test("both views fit, and Tambah laporan stays at the bottom of the screen", async ({ page }) => {
        await page.goto(JANUARY)
        await expect(rows(page)).toHaveCount(3)
        expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
        await tile(page, "Konsultasi").click()
        await expect(tile(page, "Konsultasi")).toHaveAttribute("aria-pressed", "true")
        await expect(rows(page)).toHaveCount(2)
        await tile(page, "Konsultasi").click()
        await expect(rows(page)).toHaveCount(3)

        const add = page.getByRole("button", { name: "Tambah laporan" })
        await page.mouse.wheel(0, 2000)
        const box = (await add.boundingBox())!
        expect(box.y + box.height).toBeLessThanOrEqual(844)
        expect(box.y).toBeGreaterThan(844 - 80)
        expect(box.height).toBeGreaterThanOrEqual(44)
        // The last entry can be scrolled clear of it.
        const last = (await rows(page).last().boundingBox())!
        expect(last.y + last.height).toBeLessThan(box.y)

        await page.getByRole("button", { name: "Filter", exact: true }).click()
        await expect(page.getByRole("combobox", { name: "Karyawan" })).toBeVisible()

        await page.getByRole("button", { name: "Per karyawan" }).click()
        const card = page.locator("main li").filter({ hasText: "Andi" })
        await expect(card).toContainText("Rp4.500,00")
        await expect(card).toContainText("Total kerja")
        await expect(page.getByText("Rp6.000,00").filter({ visible: true })).toBeVisible()
        expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
    })

    test("the form fills the screen", async ({ page }) => {
        await page.goto(JANUARY)
        const dialog = await openForm(page)
        await expect
            .poll(async () => dialog.boundingBox())
            .toEqual({ x: 0, y: 0, width: 390, height: 844 })
        await fill(dialog, "Pasien Ponsel")
        await dialog.getByRole("button", { name: "Tambah Racik obat lagi" }).click()
        const overflow = await dialog.evaluate((el) =>
            Math.max(...[el, ...el.querySelectorAll("fieldset")].map((e) => e.scrollWidth - e.clientWidth)),
        )
        expect(overflow).toBeLessThanOrEqual(0)
        for (const name of ["Batal", "Simpan", "Simpan & cetak"]) {
            const box = (await dialog.getByRole("button", { name, exact: true }).boundingBox())!
            expect(box.height).toBeGreaterThanOrEqual(44)
            expect(box.x + box.width).toBeLessThanOrEqual(390)
        }
    })
})
