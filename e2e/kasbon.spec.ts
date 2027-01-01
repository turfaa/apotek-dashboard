import { expect, Page, test } from "@playwright/test"
import { signIn } from "./sessions"

// Kasbon Karyawan. The stub's December 2026 has a suggested, an unmatched and
// a paid journal; February has none, March can't be read, April conflicts.
const open = (page: Page, month: string) => page.goto(`/salary/kasbon?month=${month}`)
const debtRow = (page: Page, name: string) => page.getByRole("row").filter({ has: page.getByLabel(`Potong gaji ${name}`) })

test.beforeEach(async ({ context, baseURL }) => {
    await signIn(context, baseURL!, "admin")
})

test("only admins can open it", async ({ page, context, baseURL }) => {
    await context.clearCookies()
    await signIn(context, baseURL!, "staff")
    await open(page, "2026-12")
    await expect(page).not.toHaveURL(/kasbon/)
})

test("opens on a month when the URL has none", async ({ page }) => {
    await page.goto("/salary/kasbon")
    await expect(page).toHaveURL(/month=\d{4}-\d{2}$/)
})

test("matching a journal changes the debts before it is saved", async ({ page }) => {
    await open(page, "2026-12")
    await expect(debtRow(page, "Andi")).toContainText("Rp500.000,00")
    await expect(page.getByText("1 jurnal belum punya karyawan")).toBeVisible()

    const unmatched = page.getByLabel("Karyawan untuk jurnal JRLM2612150004")
    await unmatched.click()
    await page.getByRole("option", { name: "Andi" }).click()
    await expect(debtRow(page, "Andi")).toContainText("Rp650.000,00")
    await expect(page.getByText(/belum punya karyawan/)).toHaveCount(0)

    await unmatched.click()
    await page.getByRole("option", { name: "Abaikan jurnal ini" }).click()
    await expect(debtRow(page, "Andi")).toContainText("Rp500.000,00")
    await expect(page.getByText("1 jurnal diabaikan")).toBeVisible()
})

test("the tables fit the desktop cards", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
    await open(page, "2026-12")
    await expect(debtRow(page, "Andi")).toBeVisible()
    const overflows = await page.locator("main table").evaluateAll((tables) =>
        tables.map((t) => t.parentElement!.scrollWidth - t.parentElement!.clientWidth))
    expect(overflows).toEqual([0, 0])
})

test("rows that can't be deducted say why", async ({ page }) => {
    await open(page, "2026-12")
    await expect(debtRow(page, "Citra")).toContainText("Sudah ada snapshot")
    await expect(page.getByLabel("Potong gaji Citra")).toBeDisabled()
    await expect(debtRow(page, "Dewi")).toContainText("Sudah dibayar lebih Rp25.000,00")
    // Too much for the salary is only a warning.
    await expect(debtRow(page, "Budi")).toContainText("Potongan lebih besar dari gaji bulan ini")
    await expect(page.getByLabel("Potong gaji Budi")).toBeEnabled()
})

test("deducts a part of a debt", async ({ page }) => {
    await open(page, "2026-12")
    const add = page.getByRole("button", { name: /^Tambahkan ke gaji/ })
    await expect(add).toBeDisabled()

    const amount = page.getByLabel("Dipotong dari gaji Andi")
    await amount.fill("600000")
    await expect(page.getByText("Tidak boleh lebih besar dari total utang.")).toBeVisible()
    await expect(add).toBeDisabled()
    await amount.fill("200000")
    await expect(page.getByText("Total dipotong Rp200.000,00")).toBeVisible()

    const request = page.waitForRequest((r) => r.method() === "POST" && r.url().endsWith("/employee-debts"))
    await page.getByRole("button", { name: "Tambahkan ke gaji 1 karyawan" }).click()
    expect((await request).postDataJSON()).toEqual({
        assignments: [
            { voucherNo: "JRLM2612080002", employeeID: 1, ignored: false },
            { voucherNo: "JRLM2612280003", employeeID: 2, ignored: false },
        ],
        deductions: [{ employeeID: 1, amount: "200000", expectedDebt: "500000" }],
    })
    await expect(page.getByText("Potongan ditambahkan ke gaji 1 karyawan.")).toBeVisible()
    await expect(debtRow(page, "Andi")).toContainText("Sudah ditambahkan")
    await expect(debtRow(page, "Andi")).toContainText("Rp300.000,00")
    await expect(page.getByLabel("Potong gaji Andi")).toBeDisabled()
})

test("saves the matches alone", async ({ page }) => {
    await open(page, "2026-12")
    const request = page.waitForRequest((r) => r.method() === "POST")
    await page.getByRole("button", { name: "Simpan pencocokan saja" }).click()
    expect((await request).postDataJSON().deductions).toEqual([])
    await expect(page.getByText("Pencocokan disimpan")).toBeVisible()
    await expect(page.getByRole("button", { name: "Simpan pencocokan saja" })).toBeDisabled()
})

test("a debt that changed adds nothing until it is reloaded", async ({ page }) => {
    await open(page, "2027-04")
    await page.getByLabel("Potong gaji Andi").click()
    const add = page.getByRole("button", { name: /^Tambahkan ke gaji/ })
    await add.click()
    await expect(page.getByText("Utang berubah sejak halaman dibuka")).toBeVisible()
    await expect(page.getByText("Total utang Andi sekarang Rp400.000,00, sebelumnya Rp500.000,00.")).toBeVisible()
    await expect(add).toBeDisabled()
    await page.getByRole("button", { name: "Muat angka terbaru" }).click()
    await expect(page.getByText("Utang berubah sejak halaman dibuka")).toHaveCount(0)
    await expect(page.getByLabel("Potong gaji Andi")).not.toBeChecked()
})

test("a save without a clear answer doesn't claim it failed", async ({ page }) => {
    await open(page, "2026-12")
    await page.route("**/employee-debts", (route) =>
        route.request().method() === "POST" ? route.fulfill({ status: 500, json: { message: "boom" } }) : route.continue())
    await page.getByRole("button", { name: "Simpan pencocokan saja" }).click()
    await expect(page.getByText("Belum pasti tersimpan")).toBeVisible()
})

test("says when there is nothing, when Vmedis can't be read, and when the month is too early", async ({ page }) => {
    await open(page, "2027-02")
    await expect(page.getByText("Tidak ada kasbon untuk Februari 2027")).toBeVisible()
    await expect(page.getByText(/Saldo di Vmedis Rp75.000,00 lebih besar/)).toBeVisible()
    await open(page, "2027-03")
    await expect(page.getByText("Jurnal tidak bisa diambil dari Vmedis")).toBeVisible()
    await expect(page.getByRole("button", { name: "Coba lagi" })).toBeVisible()
    await open(page, "2026-11")
    await expect(page.getByText("Bulan ini tidak bisa dipilih")).toBeVisible()
})

test("Komponen Tambahan: links here, marks the deduction, and says why it can't be deleted", async ({ page }) => {
    await page.goto("/salary/additional-components?employeeID=3&month=2026-12")
    await expect(page.getByRole("link", { name: "Ambil dari Kasbon" })).toHaveAttribute("href", "/salary/kasbon?month=2026-12")
    const row = page.getByRole("row").filter({ hasText: "Dari Kasbon" })
    await expect(row).toHaveCount(1)
    await row.getByRole("button").click()
    const dialog = page.getByRole("dialog")
    await expect(dialog).toContainText("mengembalikan utangnya ke Kasbon Karyawan")
    await dialog.getByRole("button", { name: "Hapus" }).click()
    await expect(page.getByText(/sudah ada di snapshot gaji/)).toBeVisible()
})
