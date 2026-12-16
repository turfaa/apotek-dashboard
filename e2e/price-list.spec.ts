import { expect, test } from "@playwright/test"
import { signIn, TestRole } from "./sessions"

// The backend decides which prices each role sees; the page must show
// exactly those (the stub sends them like drug/handler_v2.go).
const cases: [TestRole, { discount: boolean; prescription: boolean }][] = [
    ["admin", { discount: true, prescription: true }],
    ["staff", { discount: true, prescription: true }],
    ["reseller", { discount: true, prescription: false }],
    ["guest", { discount: false, prescription: false }],
    ["signed-out", { discount: false, prescription: false }],
]

for (const [role, sees] of cases) {
    test(`Daftar Harga prices as ${role}`, async ({ context, page, baseURL }) => {
        await signIn(context, baseURL!, role)
        await page.goto("/price-list")
        const main = page.locator("main")
        await expect(main.getByText("Harga Normal").first()).toBeVisible()
        await expect(main.getByText("Harga Diskon")).toHaveCount(sees.discount ? 3 : 0)
        await expect(main.getByText("Harga Resep")).toHaveCount(sees.prescription ? 3 : 0)
    })
}
