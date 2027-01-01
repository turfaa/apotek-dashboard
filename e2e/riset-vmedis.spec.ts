import { expect, test } from "@playwright/test"
import { signIn } from "./sessions"

// Riset Vmedis in the Asisten AI pages: the permission on the connect page,
// its label on connections, and the approval page of a Vmedis call.

test.beforeEach(async ({ context, baseURL }) => {
    await signIn(context, baseURL!, "admin")
})

test("the connect page offers Riset Vmedis off, warns when ticked, and sends it", async ({ page }) => {
    await page.goto("/assistant/connect?request=req-riset-vmedis-1")
    const box = page.getByRole("checkbox", { name: /Sertakan Riset Vmedis/ })
    await expect(box).not.toBeChecked()
    await expect(page.getByText("Data apa pun di Vmedis dapat terbaca")).toHaveCount(0)

    await box.check()
    await expect(page.getByText("Data apa pun di Vmedis dapat terbaca")).toBeVisible()
    await expect(page.getByText(/nama pasien, gaji,\s+jurnal keuangan, dan nomor rekening bank/)).toBeVisible()

    let sent: Record<string, unknown> | null = null
    await page.route("**/api/assistant/connect/**", async (route) => {
        sent = route.request().postDataJSON()
        await route.fulfill({ json: { redirectTo: "https://localhost/done" } })
    })
    await page.getByRole("button", { name: "Hubungkan" }).click()
    await expect.poll(() => sent).toMatchObject({ decision: "approve", access: "read", payroll: false, explorer: true })
})

test("the connections list labels Riset Vmedis", async ({ page }) => {
    await page.goto("/assistant")
    const row = page.getByRole("row").filter({ hasText: "Claude Code" })
    await expect(row.getByText("Riset Vmedis")).toBeVisible()
    await expect(page.getByRole("row").filter({ hasText: "ChatGPT" }).getByText("Riset Vmedis")).toHaveCount(0)
})

test("a Vmedis call's approval page shows the call and its warnings", async ({ page }) => {
    await page.goto("/assistant/approvals/approval-vmedis")
    await expect(page.getByRole("heading", { name: "Panggilan Vmedis: jurnal/delete" })).toBeVisible()
    await expect(page.getByText("POS yang sedang dipakai")).toBeVisible()
    await expect(page.getByText(/menghapus atau membatalkan data di Vmedis/)).toBeVisible()
    await expect(page.getByText("Parameter jrlid")).toBeVisible()
    await expect(page.getByRole("button", { name: "Setujui dan jalankan di Vmedis" })).toBeVisible()
})

test("an unconfirmed Vmedis call says to check in Vmedis, with a link", async ({ page }) => {
    await page.goto("/assistant/approvals/approval-vmedis-unknown")
    await expect(page.getByText("Perlu dicek")).toBeVisible()
    await expect(page.getByText("Hasilnya tidak pasti: periksa di Vmedis sebelum mencoba lagi.")).toBeVisible()
    const link = page.getByRole("link", { name: "Periksa di Vmedis" })
    await expect(link).toHaveAttribute("href", "https://vmedis.example/jurnal-v2")
    await expect(link).toHaveAttribute("rel", "noopener noreferrer")
})
