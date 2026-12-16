import { expect, Page, test } from "@playwright/test"
import { signIn } from "./sessions"

async function noSidewaysScroll(page: Page, label: string): Promise<void> {
    const [scrollWidth, innerWidth] = await page.evaluate(() => [
        document.documentElement.scrollWidth,
        window.innerWidth,
    ])
    expect(scrollWidth, label).toBeLessThanOrEqual(innerWidth)
}

const widths = [360, 768, 1024, 1280]
// Pages whose own content fits at 360px, so any overflow is the frame's.
// Edit Karyawan's bank field overflows by itself today (Release 2, NFR-6).
const pagesByRole = {
    admin: ["/statistics", "/price-list", "/attendances", "/salary/snapshots"],
    staff: ["/price-list", "/procurements/purchase-order", "/attendances"],
} as const

for (const role of ["admin", "staff"] as const) {
    test(`no sideways scrolling from the menu as ${role}`, async ({ context, page, baseURL }) => {
        await signIn(context, baseURL!, role)
        for (const width of widths) {
            await page.setViewportSize({ width, height: 800 })
            for (const path of pagesByRole[role]) {
                await page.goto(path)
                await noSidewaysScroll(page, `${path} at ${width}px`)
            }
        }
    })
}

test("signed out, reseller and guest get the header, not the sidebar", async ({ browser, baseURL }) => {
    for (const role of ["signed-out", "reseller", "guest"] as const) {
        const context = await browser.newContext()
        await signIn(context, baseURL!, role)
        const page = await context.newPage()
        await page.goto("/")
        await expect(page.locator("[data-sidebar]")).toHaveCount(0)
        const button = role === "signed-out" ? "Masuk" : "Keluar"
        await expect(page.getByRole("button", { name: button })).toBeVisible()
        for (const width of [360, 1280]) {
            await page.setViewportSize({ width, height: 800 })
            await noSidewaysScroll(page, `${role} at ${width}px`)
        }
        await context.close()
    }
})

// First visit, no saved choice: the server's HTML and CSS alone pick the
// state, so nothing changes after JavaScript loads (FR-6, FR-10).
test("first visit: sidebar state by width, without JavaScript", async ({ browser, baseURL }) => {
    const expected: [number, string][] = [
        [390, "drawer"],
        [900, "icons"],
        [1280, "full"],
    ]
    for (const [width, state] of expected) {
        const context = await browser.newContext({
            javaScriptEnabled: false,
            viewport: { width, height: 800 },
        })
        await signIn(context, baseURL!, "admin")
        const page = await context.newPage()
        await page.goto("/statistics")

        const aside = page.getByRole("complementary", { name: "Menu utama" })
        if (state === "drawer") {
            await expect(aside).toBeHidden()
            await expect(page.getByRole("button", { name: "Buka menu" })).toBeVisible()
        } else {
            await expect(aside).toBeVisible()
            const box = await aside.boundingBox()
            expect(box?.width, `${width}px`).toBe(state === "icons" ? 72 : 256)
        }
        await context.close()
    }
})

test("the sidebar remembers collapsing, and the menu works by keyboard", async ({ context, page, baseURL }) => {
    await signIn(context, baseURL!, "staff")
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto("/attendances/types")
    // STAFF can't open this page: it lands on Daftar Harga.
    await expect(page).toHaveURL(/\/$/)

    await page.goto("/procurements/rejected-drugs/1")
    const aside = page.getByRole("complementary", { name: "Menu utama" })
    await expect(aside.getByRole("link", { name: "Obat Tertolak" })).toHaveAttribute("aria-current", "page")

    await aside.getByRole("button", { name: "Ciutkan menu" }).click()
    await expect.poll(async () => (await aside.boundingBox())?.width).toBe(72)
    await page.reload()
    await expect.poll(async () => (await aside.boundingBox())?.width).toBe(72)

    // The rail: open a group by keyboard and follow a link.
    await aside.getByRole("button", { name: "Supplier" }).focus()
    await page.keyboard.press("Enter")
    await page.getByRole("link", { name: "Daftar Supplier" }).click()
    await expect(page).toHaveURL(/\/procurements\/suppliers$/)

    await aside.getByRole("button", { name: "Lebarkan menu" }).click()
    await expect.poll(async () => (await aside.boundingBox())?.width).toBe(256)
})

test("page search and the phone drawer", async ({ context, page, baseURL }) => {
    await signIn(context, baseURL!, "admin")
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto("/statistics")
    const aside = page.getByRole("complementary", { name: "Menu utama" })
    await aside.getByRole("searchbox", { name: "Cari halaman" }).fill("token")
    await expect(aside.getByRole("link", { name: /Token Vmedis/ })).toBeVisible()
    await aside.getByRole("searchbox", { name: "Cari halaman" }).fill("zzz")
    await expect(aside.getByText("Tidak ada halaman dengan nama itu. Coba kata lain.")).toBeVisible()

    await page.setViewportSize({ width: 390, height: 800 })
    await page.getByRole("button", { name: "Buka menu" }).click()
    const drawer = page.getByRole("dialog")
    await drawer.getByRole("button", { name: "Gaji" }).click()
    await drawer.getByRole("link", { name: "Snapshot Gaji" }).click()
    await expect(page).toHaveURL(/\/salary\/snapshots$/)
    await expect(drawer).toBeHidden()
})

test("printing hides the frame and keeps the page", async ({ context, page, baseURL }) => {
    await signIn(context, baseURL!, "admin")
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto("/shifts")
    await page.emulateMedia({ media: "print" })
    await expect(page.getByRole("complementary", { name: "Menu utama" })).toBeHidden()
    await expect(page.getByRole("button", { name: "Cetak", exact: true })).toBeHidden()
    await expect(page.getByRole("heading", { name: "Laporan Shift" })).toBeVisible()
    await expect(page.getByText("Shift kasir dari Vmedis pada rentang tanggal yang dipilih.")).toBeHidden()
})

test("?print=true prints the page, not its loading screen", async ({ context, page, baseURL }) => {
    await signIn(context, baseURL!, "admin")
    // Record what is on screen at the moment the page asks to print.
    await page.addInitScript(() => {
        const w = window as typeof window & { printedText?: string }
        w.print = () => {
            w.printedText = [...document.querySelectorAll("main h1, main span")]
                .filter((el) => el.checkVisibility())
                .map((el) => el.textContent)
                .join(" | ")
        }
    })
    await page.goto("/shifts?print=true")
    const printed = await page.waitForFunction(() => (window as typeof window & { printedText?: string }).printedText)
    const text = String(await printed.jsonValue())
    expect(text).toContain("Laporan Shift")
    expect(text).not.toContain("Sedang memuat")
    await expect(page).toHaveURL(/\/shifts$/)
})
