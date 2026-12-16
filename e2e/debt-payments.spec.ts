import { expect, test } from "@playwright/test"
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
