import { expect, test } from "@playwright/test"
import { signIn } from "./sessions"

// Manage, form and detail pages (FR-22..FR-25, NFR-6).
const pages = [
    "/procurements/rejected-drugs",
    "/procurements/rejected-drugs/1",
    "/procurements/suppliers",
    "/attendances/quotas",
    "/attendances/types",
    "/attendances/types/new",
    "/works/types",
    "/works/types/new",
    "/vmedis/tokens",
    "/employees/new",
    "/employees/1/edit",
]

test.beforeEach(async ({ context, baseURL }) => {
    await signIn(context, baseURL!, "admin")
})

for (const path of pages) {
    test(`${path} fits a phone`, async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 })
        await page.goto(path)
        await expect(page.locator("main h1")).toBeVisible()
        await page.waitForLoadState("networkidle")
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
        expect(overflow).toBeLessThanOrEqual(0)
    })
}

test("Obat Tertolak: one visible action per row, the rest in a menu", async ({ page }) => {
    await page.goto("/procurements/rejected-drugs")
    const row = page.getByRole("row").filter({ hasText: "Obat ditolak 1" })
    await expect(row.getByRole("link", { name: "Lihat" })).toBeVisible()

    await row.getByRole("button", { name: "Aksi lain" }).click()
    await page.getByRole("menuitem", { name: "Ubah status" }).click()
    await expect(page.getByRole("dialog")).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(page.getByRole("dialog")).toBeHidden()

    await row.getByRole("button", { name: "Aksi lain" }).click()
    await page.getByRole("menuitem", { name: "Hapus" }).click()
    await expect(page.getByRole("alertdialog")).toContainText("Hapus Obat Tertolak")
})

test("Obat Tertolak detail: the record reads as a list on phones", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto("/procurements/rejected-drugs/1")
    const details = page.locator("main dl")
    await expect(details).toContainText("Status")
    await expect(details).toContainText("Belum Diselesaikan")
    await expect(page.getByRole("button", { name: "Ubah status" })).toBeVisible()
})

test("forms are grouped in sections, with Batal before the named save button", async ({ page }) => {
    await page.goto("/employees/1/edit")
    for (const name of ["Data karyawan", "Status", "Rekening bank"]) {
        await expect(page.getByRole("heading", { name, exact: true })).toBeVisible()
    }
    const cancel = page.getByRole("link", { name: "Batal" })
    const save = page.getByRole("button", { name: "Simpan perubahan" })
    await expect(cancel).toHaveAttribute("href", "/employees")
    const [c, s] = await Promise.all([cancel.boundingBox(), save.boundingBox()])
    expect(c!.x).toBeLessThan(s!.x)

    await page.goto("/works/types/new")
    await expect(page.getByRole("heading", { name: "Gaji", exact: true })).toBeVisible()
    await expect(page.getByRole("button", { name: "Tambah jenis pekerjaan" })).toBeVisible()
})

test("Token Vmedis: the delete button is labelled", async ({ page }) => {
    await page.goto("/vmedis/tokens")
    await expect(page.getByRole("button", { name: "Hapus", exact: true })).toBeVisible()
})
