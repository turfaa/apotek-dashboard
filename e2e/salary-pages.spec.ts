import { expect, test } from "@playwright/test"
import { signIn } from "./sessions"

// Salary pages (FR-22..FR-26): manage, pick-and-view and detail layouts.
const pages = [
    "/salary/calculator?employeeID=1",
    "/salary/static-components?employeeID=1",
    "/salary/additional-components?employeeID=1",
    "/salary/kasbon?month=2026-12",
    "/salary/extra-infos?employeeID=1",
    "/salary/leave-conversions?month=2024-11",
    "/salary/snapshots",
    "/salary/snapshots/1",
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

test("Snapshot Gaji: one next step per row, the rest in a menu", async ({ page }) => {
    await page.goto("/salary/snapshots")
    const unposted = page.getByRole("row").filter({ hasText: "Belum diposting" })
    const posted = page.getByRole("row").filter({ hasText: "Sudah diposting" })
    await expect(unposted.getByRole("button", { name: "Posting ke Jurnal" })).toBeVisible()
    await expect(posted.getByRole("link", { name: "Lihat" })).toBeVisible()
    await expect(posted.getByRole("button", { name: /Posting/ })).toHaveCount(0)

    await posted.getByRole("button", { name: /^Aksi lain/ }).click()
    await expect(page.getByRole("menuitem", { name: "Unduh Slip Gaji (PDF)" })).toBeVisible()
    await expect(page.getByRole("menuitem", { name: /^Hapus/ })).toHaveAttribute("data-disabled", "")
    await page.keyboard.press("Escape")

    await unposted.getByRole("button", { name: /^Aksi lain/ }).click()
    await page.getByRole("menuitem", { name: "Hapus", exact: true }).click()
    await expect(page.getByRole("dialog")).toContainText("Hapus Snapshot Gaji")
})

test("Snapshot Gaji: the table fits the desktop card", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
    await page.goto("/salary/snapshots")
    const table = page.locator("main table").first()
    await expect(table).toBeVisible()
    const overflow = await table.evaluate((el) => el.parentElement!.scrollWidth - el.parentElement!.clientWidth)
    expect(overflow).toBeLessThanOrEqual(0)
})

test("Kalkulator Gaji: nothing picked says what to do", async ({ page }) => {
    await page.goto("/salary/calculator")
    await expect(page.getByText("Belum ada karyawan dipilih")).toBeVisible()
    await expect(page.getByText("Pilih karyawan di atas untuk melihat data gaji.")).toBeVisible()
})

test("Snapshot detail: posting is the main action, delete is not solid red", async ({ page }) => {
    await page.goto("/salary/snapshots/1")
    const post = page.getByRole("button", { name: "Posting ke Jurnal Vmedis" })
    const pdf = page.getByRole("button", { name: "Unduh PDF" })
    const del = page.getByRole("button", { name: "Hapus Snapshot" })
    await expect(post).toBeVisible()
    const [p, d] = await Promise.all([post.boundingBox(), pdf.boundingBox()])
    expect(p!.x).toBeLessThan(d!.x)
    await expect(del).not.toHaveClass(/bg-destructive/)
})

test("Unduh File Transfer OCBC: shows who OCBC will notify by email", async ({ page }) => {
    // The stub's snapshots are of this month; the page opens on the last one.
    const month = (await (await page.request.get("/api/salary/snapshots")).json())[0].month
    await page.goto(`/salary/snapshots?month=${month}`)
    await page.getByRole("button", { name: "Unduh File Transfer OCBC" }).click()
    const dialog = page.getByRole("dialog")
    await expect(dialog.getByRole("row").filter({ hasText: "Andi" })).toContainText("Notifikasi ke andi@example.com")
    await expect(dialog.getByText(/^Notifikasi ke/)).toHaveCount(1)
})
