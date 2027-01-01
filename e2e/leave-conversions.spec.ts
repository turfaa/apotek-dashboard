import { expect, Page, test } from "@playwright/test"
import { signIn } from "./sessions"

// Uangkan Cuti. In the stub every month starts from the same balances, so
// each test that saves uses its own month. November 2024 is fixed: Budi's
// salary is snapshotted and Citra has converted 4 days.
const open = (page: Page, month: string) => page.goto(`/salary/leave-conversions?month=${month}`)
const row = (page: Page, name: string) => page.getByRole("table").first().getByRole("row").filter({ hasText: name })
const history = (page: Page) => page.getByRole("table").nth(1)
const convert = (page: Page) => page.getByRole("button", { name: "Uangkan cuti", exact: true })

// Cancels what an earlier run left: the stub keeps it until it restarts.
async function reset(page: Page, month: string): Promise<void> {
    const { conversions } = await (await page.request.get(`/api/salary/leave-conversions?month=${month}`)).json()
    for (const { id } of conversions) {
        expect((await page.request.delete(`/api/salary/leave-conversions/${id}`)).status()).toBe(204)
    }
}

test.beforeEach(async ({ context, baseURL }) => {
    await signIn(context, baseURL!, "admin")
})

test("nobody is ticked at first, and closed rows say why", async ({ page }) => {
    await open(page, "2024-11")
    await expect(page.getByRole("heading", { name: "Uangkan Cuti" })).toBeVisible()
    await expect(page.getByText("setelah 30 November 2024")).toBeVisible()

    const andi = row(page, "Andi")
    await expect(andi.getByRole("checkbox")).not.toBeChecked()
    await expect(andi).toContainText("termasuk 1 jatah setelah November 2024")
    await expect(andi.getByRole("textbox")).toHaveValue("9")
    await expect(convert(page)).toBeDisabled()

    await expect(row(page, "Budi").getByRole("checkbox")).toBeDisabled()
    await expect(row(page, "Budi").getByRole("link", { name: "Gaji November 2024 sudah di-snapshot" })).toHaveAttribute("href", "/salary/snapshots/2")
    await expect(row(page, "Citra").getByRole("checkbox")).toBeDisabled()
    await expect(row(page, "Citra")).toContainText("4 hari sudah diuangkan untuk bulan ini")

    await expect(history(page).getByRole("row", { name: /Citra/ })).toContainText("Menunggu snapshot")
    const paid = history(page).getByRole("row", { name: /Budi/ })
    await expect(paid).toContainText("Sudah di-snapshot")
    await expect(paid.getByRole("button")).toHaveCount(0)
    await expect(paid.getByRole("link", { name: "Lihat snapshot" })).toBeVisible()
})

test("convert two employees, then cancel one", async ({ page }) => {
    await reset(page, "2024-10")
    await open(page, "2024-10")
    await expect(row(page, "Citra")).toContainText("Tidak ada cuti yang bisa diuangkan")
    await page.getByRole("checkbox", { name: "Pilih semua" }).click()
    await row(page, "Budi").getByRole("textbox").fill("3")
    await expect(row(page, "Budi")).toContainText("3 hari")
    await expect(page.getByText("2 karyawan, 12 hari")).toBeVisible()

    await convert(page).click()
    const dialog = page.getByRole("dialog", { name: "Uangkan cuti 2 karyawan?" })
    await expect(dialog).toContainText("Oktober 2024")
    await expect(dialog.getByRole("row", { name: /Andi/ })).toContainText("Rp675.000,00")
    await expect(dialog).toContainText("Rp885.000,00")
    await dialog.getByRole("button", { name: "Uangkan 12 hari" }).click()

    await expect(page.getByText("12 hari cuti diuangkan")).toBeVisible()
    await expect(row(page, "Andi")).toContainText("9 hari sudah diuangkan untuk bulan ini")
    await expect(history(page).getByRole("row", { name: /Budi/ })).toContainText("Akun admin")

    await page.getByRole("button", { name: "Batalkan uang cuti Budi" }).click()
    const cancel = page.getByRole("dialog", { name: "Batalkan uang cuti?" })
    await expect(cancel).toContainText("3 hari dikembalikan ke sisa cuti Budi")
    await cancel.getByRole("button", { name: "Ya, batalkan" }).click()
    await expect(page.getByText("3 hari dikembalikan ke sisa cuti Budi.")).toBeVisible()
    await expect(row(page, "Budi").getByRole("checkbox")).toBeEnabled()
    await expect(row(page, "Budi").getByRole("textbox")).toHaveValue("5")
    await expect(history(page).getByRole("row", { name: /Budi/ })).toHaveCount(0)
})

test("days outside 1 to the convertible days can't be saved", async ({ page }) => {
    await open(page, "2024-09")
    const days = row(page, "Andi").getByRole("textbox")
    for (const bad of ["0", "10", "1.5", ""]) {
        await days.fill(bad)
        await expect(row(page, "Andi")).toContainText("Isi 1 sampai 9")
        await expect(convert(page)).toBeDisabled()
    }
    await days.fill("1")
    await expect(convert(page)).toBeEnabled()
})

test("leave converted elsewhere meanwhile: nobody is saved, and the page says whose", async ({ page }) => {
    await reset(page, "2024-08")
    await open(page, "2024-08")
    await page.getByRole("checkbox", { name: "Pilih semua" }).click()
    const { candidates } = await (await page.request.get("/api/salary/leave-conversions?month=2024-08")).json()
    await page.request.post("/api/salary/leave-conversions", {
        data: { month: "2024-08", items: [{ employeeID: 2, attendanceTypeID: candidates[0].attendanceType.id, days: 1 }] },
    })

    await convert(page).click()
    await page.getByRole("dialog").getByRole("button", { name: "Uangkan 14 hari" }).click()
    const alert = page.getByRole("alert").filter({ hasText: "Belum ada cuti yang diuangkan" })
    await expect(alert).toContainText("Cuti Budi sudah diuangkan ke gaji Agustus 2024.")
    // Andi is still picked, and nothing of Andi's was saved.
    await expect(row(page, "Andi").getByRole("checkbox")).toBeChecked()
    await expect(page.getByText("1 karyawan, 9 hari")).toBeVisible()
    await expect(history(page).getByRole("row", { name: /Andi/ })).toHaveCount(0)
})

test("a balance that changed shows the new one, unticked", async ({ page }) => {
    await open(page, "2024-07")
    await row(page, "Andi").getByRole("checkbox").click()
    await page.route("**/api/salary/leave-conversions*", async (route) => {
        if (route.request().method() === "POST") {
            return route.fulfill({ status: 409, json: { error: "balance_changed", message: "x", employeeID: 1 } })
        }
        const response = await route.fetch()
        const body = await response.json()
        Object.assign(body.candidates[0], { remainingDays: 3, convertibleDays: 2 })
        return route.fulfill({ response, json: body })
    })
    await convert(page).click()
    await page.getByRole("dialog").getByRole("button", { name: "Uangkan 9 hari" }).click()
    await expect(page.getByText("Sisa cuti Andi sudah berubah. Sekarang 2 hari bisa diuangkan.")).toBeVisible()
    await expect(row(page, "Andi").getByRole("checkbox")).not.toBeChecked()
    await expect(row(page, "Andi").getByRole("textbox")).toHaveValue("2")
})

test("without an answer, it doesn't claim nothing was saved", async ({ page }) => {
    await open(page, "2024-07")
    await row(page, "Andi").getByRole("checkbox").click()
    await page.route("**/api/salary/leave-conversions", (route) => route.abort())
    await convert(page).click()
    await page.getByRole("dialog").getByRole("button", { name: "Uangkan 9 hari" }).click()
    await expect(page.getByText("Cuti mungkin belum diuangkan")).toBeVisible()
})

test("data that fails to load can be retried", async ({ page }) => {
    await page.route("**/api/salary/leave-conversions*", (route) => route.abort())
    await open(page, "2024-07")
    await expect(page.getByText("Data cuti gagal dimuat")).toBeVisible()
    await page.unroute("**/api/salary/leave-conversions*")
    await page.getByRole("button", { name: "Coba lagi" }).click()
    await expect(row(page, "Andi")).toBeVisible()
})

test("a month that hasn't started opens the default one", async ({ page }) => {
    await open(page, "2999-01")
    await expect(page).not.toHaveURL(/2999/)
    await expect(row(page, "Andi")).toBeVisible()
})

test("printing leaves out checkboxes, inputs and buttons", async ({ page }) => {
    // Looked at while printing: the page leaves print mode right after.
    await page.addInitScript(() => {
        window.print = () => {
            const main = document.querySelector("main")!
            document.documentElement.dataset.printed = JSON.stringify({
                controls: main.querySelectorAll("button, input, [role=checkbox]").length,
                text: main.textContent,
            })
        }
    })
    await page.goto("/salary/leave-conversions?month=2024-11&print=true")
    await expect(page.locator("html")).toHaveAttribute("data-printed", /./)
    const printed = JSON.parse((await page.locator("html").getAttribute("data-printed"))!)
    expect(printed.controls).toBe(0)
    expect(printed.text).toContain("Andi")
    expect(printed.text).toContain("Menunggu snapshot")
})

test("linked from Kuota Kehadiran and Kalkulator Gaji", async ({ page }) => {
    await page.goto("/attendances/quotas")
    await expect(page.getByRole("link", { name: "Uangkan cuti", exact: true })).toHaveAttribute("href", "/salary/leave-conversions")
    await page.getByRole("tab", { name: "Riwayat Perubahan" }).click()
    for (const label of ["Jatah Bulanan", "Cuti Diuangkan", "Uang Cuti Dibatalkan"]) {
        await expect(page.getByText(label, { exact: true })).toBeVisible()
    }

    await page.goto("/salary/calculator?month=2024-11&employeeID=3")
    await expect(page.getByRole("link", { name: "Cuti diuangkan" })).toHaveAttribute("href", "/salary/leave-conversions?month=2024-11")
})

test("staff can't open it", async ({ page, context, baseURL }) => {
    await context.clearCookies()
    await signIn(context, baseURL!, "staff")
    await open(page, "2024-11")
    await expect(page).not.toHaveURL(/leave-conversions/)
    expect((await page.request.get("/api/salary/leave-conversions?month=2024-11")).status()).toBe(401)
})
