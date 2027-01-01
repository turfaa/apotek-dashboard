import { expect, Locator, Page, test } from "@playwright/test"
import { signIn } from "./sessions"

// Penjualan Barang ED. The stub's January 2025 has four fixed records: two of
// Andi (one sold in December 2024, whose salary is snapshotted), one of Budi
// and one of Citra, whose January salary is snapshotted. Recent sale lines
// are the candidates to add; adding them doesn't touch January.
const JANUARY = "/ed-sales?month=2025-01"

const rows = (page: Page) => page.getByRole("list", { name: "Penjualan ED" }).getByRole("listitem")
const row = (page: Page, drug: string) => rows(page).filter({ hasText: drug })
const sheet = (page: Page) => page.getByRole("dialog", { name: "Tambah penjualan ED" })
const candidate = (dialog: Locator, drug: string) =>
    dialog.getByRole("list", { name: "Penjualan", exact: true }).getByRole("listitem").filter({ hasText: drug })

async function sidewaysScroll(page: Page): Promise<number> {
    return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
}

test.describe("as staff", () => {
    test.beforeEach(async ({ context, baseURL }) => {
        await signIn(context, baseURL!, "staff")
    })

    test("the month's totals, recap and records, by the month the bonus is paid in", async ({ page }) => {
        await page.goto(JANUARY)
        await expect(page.getByRole("heading", { name: "Penjualan Barang ED" })).toBeVisible()
        await expect(page.getByText("Total penjualan ED")).toBeVisible()
        await expect(page.getByText("Rp108.000,00").first()).toBeVisible()
        await expect(page.getByText("Rp10.800,00").first()).toBeVisible()
        await expect(page.getByText("Sebagian di-snapshot")).toBeVisible()

        const recap = page.getByRole("region", { name: "Rekap per karyawan" })
        await expect(recap.getByRole("row", { name: /Andi/ })).toContainText("2")

        await expect(rows(page)).toHaveCount(4)
        // Sold in December, paid in January.
        await expect(row(page, "Obat Contoh G Krim")).toContainText("Penjualan Des")
        await expect(row(page, "Obat Contoh H Sirup")).toContainText("dari Kasir")

        // Citra's January salary is snapshotted: the record is locked.
        const locked = row(page, "Obat Contoh I Salep")
        await expect(locked.getByRole("img", { name: "Terkunci: gaji sudah di-snapshot" })).toBeVisible()
        await expect(locked.getByRole("button")).toHaveCount(0)

        // Staff delete but don't reassign, and see invoices as text.
        const open = row(page, "Obat Contoh F Tablet")
        await expect(open.getByRole("button", { name: "Hapus Obat Contoh F Tablet" })).toBeVisible()
        await expect(open.getByRole("button", { name: /Ubah penerima/ })).toHaveCount(0)
        await expect(open.getByRole("link")).toHaveCount(0)
    })

    test("search and the employee filter narrow the list", async ({ page }) => {
        await page.goto(JANUARY)
        const search = page.getByRole("textbox", { name: "Cari obat atau no. faktur" })
        await search.fill("0301")
        await expect(rows(page)).toHaveCount(1)
        await expect(rows(page)).toContainText("Obat Contoh H Sirup")
        await search.fill("")

        // Kalkulator Gaji links here with the employee picked.
        await page.goto(`${JANUARY}&employeeID=1`)
        await expect(rows(page)).toHaveCount(2)
        await expect(rows(page)).toContainText([/Obat Contoh F Tablet|Obat Contoh G Krim/, /Obat Contoh F Tablet|Obat Contoh G Krim/])
    })

    test("Tambah: re-sync today's sales from Vmedis without waiting for the schedule", async ({ page }) => {
        await page.goto("/ed-sales")
        await page.getByRole("button", { name: "Tambah penjualan ED" }).click()
        const dialog = sheet(page)
        await expect(dialog).toContainText(/Data diperbarui otomatis tiap 15 menit · terakhir \d{2}\.\d{2}\./)

        const button = dialog.getByRole("button", { name: "Perbarui dari Vmedis" })
        await button.click()
        await expect(dialog.getByRole("button", { name: "Memperbarui…" })).toBeDisabled()
        await expect(dialog).toContainText("Mengambil penjualan hari ini dari Vmedis")

        // The stub's run takes 3 seconds; the sheet polls until it ends.
        await expect(page.getByText("Data penjualan diperbarui dari Vmedis")).toBeVisible({ timeout: 15_000 })
        await expect(button).toBeEnabled()
        await expect(candidate(dialog, "Obat Contoh A 500 mg")).toBeVisible()
    })

    test("Tambah: roll-forward notice, unlinked sellers and already-recorded lines", async ({ page }) => {
        await page.goto("/ed-sales")
        await page.getByRole("button", { name: "Tambah penjualan ED" }).click()
        const dialog = sheet(page)
        await expect(dialog).toBeVisible()
        await expect(dialog).toContainText("Hanya baris obat yang diberi diskon yang muncul.")

        // Budi's salary of the sale month is snapshotted.
        await expect(candidate(dialog, "Obat Contoh B Sirup")).toContainText(/sudah di-snapshot · masuk gaji/)
        await expect(candidate(dialog, "Obat Contoh B Sirup")).toContainText("dari Kasir (Sales kosong)")
        await expect(candidate(dialog, "Obat Contoh J Puyer")).toContainText('Kasir "kasir.lama" belum ditautkan ke karyawan')
        // Older than 7 days, until the range is widened.
        await expect(candidate(dialog, "Obat Contoh E Kapsul")).toHaveCount(0)
        await dialog.getByRole("combobox", { name: "Rentang tanggal" }).click()
        await page.getByRole("option", { name: "30 hari terakhir" }).click()
        await expect(candidate(dialog, "Obat Contoh E Kapsul")).toBeVisible()

        // Lines sold at full price show only when asked for.
        await expect(candidate(dialog, "Obat Contoh K Kaplet")).toHaveCount(0)
        await dialog.getByRole("switch", { name: "Tampilkan juga penjualan tanpa diskon" }).click()
        await expect(candidate(dialog, "Obat Contoh K Kaplet")).toContainText("Tanpa diskon")
        await expect(dialog).toContainText("Semua baris obat muncul")
        await dialog.getByRole("switch", { name: "Tampilkan juga penjualan tanpa diskon" }).click()
        await expect(candidate(dialog, "Obat Contoh K Kaplet")).toHaveCount(0)

        // Nothing found offers a wider range.
        await dialog.getByRole("combobox", { name: "Rentang tanggal" }).click()
        await page.getByRole("option", { name: "7 hari terakhir" }).click()
        await dialog.getByRole("searchbox", { name: "Cari no. faktur atau nama obat" }).fill("tidak ada obat ini")
        await expect(dialog.getByRole("button", { name: "Perluas ke 30 hari" })).toBeVisible()
    })
})

test.describe("returns (Retur Penjualan)", () => {
    test.beforeEach(async ({ context, baseURL }) => {
        await signIn(context, baseURL!, "staff")
    })

    // February 2025: Andi's Obat Contoh N Kapsul (Rp36.000) came back 1 of 4
    // (Rp9.000); Budi's Obat Contoh O Salep came back after his February
    // salary was snapshotted.
    test("the bonus is paid on what stayed sold, and a snapshot isn't changed", async ({ page }) => {
        await page.goto("/ed-sales?month=2025-02")
        const returned = row(page, "Obat Contoh N Kapsul")
        await expect(returned).toContainText("Diretur 1 Strip")
        await expect(returned).toContainText("Rp27.000,00")
        await expect(returned).toContainText("Sebelum retur Rp36.000,00")
        await expect(returned).toContainText("bonus Rp2.700,00")

        await expect(row(page, "Obat Contoh O Salep")).toContainText("Diretur setelah gaji di-snapshot")
        // The recap counts what stayed sold.
        const recap = page.getByRole("region", { name: "Rekap per karyawan" })
        await expect(recap.getByRole("row", { name: /Andi/ })).toContainText("Rp27.000,00")
    })

    test("a month whose returns couldn't be checked says so", async ({ page }) => {
        await page.goto("/ed-sales?month=2025-03")
        await expect(page.getByRole("status").filter({ hasText: "Retur penjualan belum bisa dicek" })).toBeVisible()
    })

    test("a line returned in full can't be picked; one returned in part says how much", async ({ page }) => {
        await page.goto("/ed-sales")
        await page.getByRole("button", { name: "Tambah penjualan ED" }).click()
        const dialog = sheet(page)

        const full = candidate(dialog, "Obat Contoh L Sirup")
        await expect(full).toContainText("Sudah diretur semua")
        await expect(full.getByRole("checkbox")).toBeDisabled()
        await expect(candidate(dialog, "Obat Contoh M Tablet")).toContainText("Diretur 1 Strip")
    })
})

test.describe("as admin", () => {
    test.beforeEach(async ({ context, baseURL }) => {
        await signIn(context, baseURL!, "admin")
    })

    test("add lines, with a picked recipient, then reassign and delete one", async ({ page }) => {
        await page.goto("/ed-sales")
        await page.getByRole("button", { name: "Tambah penjualan ED" }).click()
        const dialog = sheet(page)

        await candidate(dialog, "Obat Contoh A 500 mg").getByRole("checkbox").click()
        await expect(dialog.getByRole("status")).toHaveText("1 dipilih · Total Rp30.000,00 · Bonus Rp3.000,00")

        // An unlinked seller needs a recipient before saving.
        await candidate(dialog, "Obat Contoh C Salep").getByRole("checkbox").click()
        const save = dialog.getByRole("button", { name: "Simpan" })
        await expect(save).toBeDisabled()
        await expect(dialog).toContainText("Pilih penerima bonus untuk 1 baris.")
        await dialog.getByRole("combobox", { name: "Penerima bonus Obat Contoh C Salep" }).click()
        await page.getByRole("option", { name: "Citra" }).click()
        await expect(save).toBeEnabled()
        await save.click()

        await expect(page.getByText("2 penjualan ED dicatat")).toBeVisible()
        await expect(dialog).toBeHidden()
        const added = row(page, "Obat Contoh A 500 mg")
        await expect(added).toContainText("Andi")
        await expect(added).toContainText("dari Sales")
        await expect(added).toContainText("Dicatat Akun admin")
        await expect(row(page, "Obat Contoh C Salep")).toContainText("dipilih manual")

        // A recorded line can't be ticked again.
        await page.getByRole("button", { name: "Tambah penjualan ED" }).click()
        await expect(candidate(dialog, "Obat Contoh A 500 mg")).toContainText("Sudah dicatat")
        await expect(candidate(dialog, "Obat Contoh A 500 mg").getByRole("checkbox")).toBeDisabled()
        await dialog.getByRole("button", { name: "Batal" }).click()

        // Ubah penerima.
        await added.getByRole("button", { name: "Ubah penerima Obat Contoh A 500 mg" }).click()
        const change = page.getByRole("dialog", { name: "Ubah penerima bonus" })
        await change.getByRole("combobox").click()
        await page.getByRole("option", { name: "Budi" }).click()
        await change.getByRole("button", { name: "Simpan" }).click()
        await expect(change).toBeHidden()
        // Budi's salary of this month may be snapshotted: the record may move
        // to next month. Either way it no longer says Andi from Sales.
        await expect(row(page, "Obat Contoh A 500 mg").filter({ hasText: "dari Sales" })).toHaveCount(0)

        // Hapus.
        const manual = row(page, "Obat Contoh C Salep")
        await manual.getByRole("button", { name: "Hapus Obat Contoh C Salep" }).click()
        const confirm = page.getByRole("dialog", { name: "Hapus penjualan ED?" })
        await confirm.getByRole("button", { name: "Hapus" }).click()
        await expect(page.getByText("Penjualan ED dihapus")).toBeVisible()
        await expect(row(page, "Obat Contoh C Salep")).toHaveCount(0)
    })

    test("a line sold at full price can be recorded too", async ({ page }) => {
        await page.goto("/ed-sales")
        await page.getByRole("button", { name: "Tambah penjualan ED" }).click()
        const dialog = sheet(page)
        await dialog.getByRole("switch", { name: "Tampilkan juga penjualan tanpa diskon" }).click()
        await candidate(dialog, "Obat Contoh K Kaplet").getByRole("checkbox").click()
        await expect(dialog.getByRole("status")).toHaveText("1 dipilih · Total Rp16.000,00 · Bonus Rp1.600,00")
        await dialog.getByRole("button", { name: "Simpan" }).click()

        await expect(page.getByText("1 penjualan ED dicatat")).toBeVisible()
        await expect(row(page, "Obat Contoh K Kaplet")).toContainText("Tanpa diskon")
    })

    test("admins see invoice links and Ubah on open records", async ({ page }) => {
        await page.goto(JANUARY)
        const open = row(page, "Obat Contoh F Tablet")
        await expect(open.getByRole("link", { name: "INV/2501/0101" })).toHaveAttribute(
            "href",
            "/sales/invoices?from=2025-01-10&until=2025-01-10&invoice=INV%2F2501%2F0101",
        )
        await expect(open.getByRole("button", { name: "Ubah penerima Obat Contoh F Tablet" })).toBeVisible()
    })

    test("Kalkulator Gaji links the ED bonus to its records", async ({ page }) => {
        await page.goto("/salary/calculator?month=2025-01&employeeID=1")
        await expect(page.getByRole("link", { name: "Bonus penjualan ED" })).toHaveAttribute(
            "href",
            "/ed-sales?month=2025-01&employeeID=1",
        )
    })

    test("the employee form has the Vmedis accounts", async ({ page }) => {
        await page.goto("/employees/1/edit")
        await expect(page.getByLabel("Nama Sales di Vmedis")).toHaveValue("Andi Sales")
        await expect(page.getByLabel("Username Kasir di Vmedis")).toHaveValue("kasir.andi")
    })
})

test.describe("on a phone", () => {
    test.use({ viewport: { width: 390, height: 844 } })

    test("no sideways scroll, and the add button is at the bottom", async ({ context, baseURL, page }) => {
        await signIn(context, baseURL!, "admin")
        await page.goto(JANUARY)
        await expect(rows(page)).toHaveCount(4)
        expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)

        await page.getByRole("button", { name: "Tambah penjualan ED" }).click()
        await expect(sheet(page)).toBeVisible()
        expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
    })
})
