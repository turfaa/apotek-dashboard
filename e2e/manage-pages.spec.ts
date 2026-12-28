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

test("Daftar Supplier: a card per supplier on phones, with every field", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto("/procurements/suppliers")
    await expect(page.locator("main table").filter({ visible: true })).toHaveCount(0)

    const cards = page.locator("main ol > li").filter({ visible: true })
    await expect(cards).toHaveCount(2)
    for (const text of ["SS", "PT Sumber Sehat", "Jl. Merdeka 1, Bandung", "022-123 / 0812", "1111111111", "a.n. PT SUMBER SEHAT"]) {
        await expect(cards.first()).toContainText(text)
    }
    await expect(cards.first().getByRole("button", { name: "Ubah rekening PT Sumber Sehat" })).toBeVisible()

    await cards.nth(1).getByRole("button", { name: "Isi rekening PT Medika Jaya" }).click()
    await expect(page.getByRole("dialog")).toBeVisible()
    await page.keyboard.press("Escape")

    await page.setViewportSize({ width: 768, height: 900 })
    await expect(page.locator("main table").filter({ visible: true })).toHaveCount(1)
    await expect(cards).toHaveCount(0)
})

test("Edit Karyawan: the email can be set, changed and removed", async ({ page }) => {
    // Employee 2 has no email in the stub, and no other test edits them.
    const email = page.getByLabel("Email (opsional)")
    const save = page.getByRole("button", { name: "Simpan perubahan" })

    await page.goto("/employees/2/edit")
    await expect(email).toHaveValue("")
    await email.fill("bukan email")
    await save.click()
    await expect(page.getByText("Alamat email tidak valid.")).toBeVisible()

    for (const value of ["budi@example.com", "budi.baru@example.com", ""]) {
        await email.fill(value)
        await save.click()
        await page.waitForURL("**/employees")
        await page.goto("/employees/2/edit")
        await expect(email).toHaveValue(value)
    }
})
