import { expect, test } from "@playwright/test"
import { readdirSync } from "node:fs"
import { join, relative, sep } from "node:path"
import { isPageAllowed } from "../lib/access"
import { Role } from "../lib/api/auth"
import { roles, sessionCookie } from "./sessions"

// Every page under app/ opens or redirects to "/" exactly as lib/access.ts
// says, for every role (FR-14, NFR-4). Dynamic segments are filled with 1,
// which the stub API knows.
const APP_DIR = join(process.cwd(), "app")

function pagePaths(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const path = join(dir, entry.name)
        if (entry.isDirectory()) return pagePaths(path)
        if (!/^page\.tsx$/.test(entry.name)) return []
        const segments = relative(APP_DIR, dir)
            .split(sep)
            .filter(Boolean)
            .map((s) => (/^\[.*\]$/.test(s) ? "1" : s))
        return [`/${segments.join("/")}`]
    })
}

const paths = pagePaths(APP_DIR)

for (const role of roles) {
    test(`page access as ${role}`, async ({ request }) => {
        const cookie = await sessionCookie(role)
        const tableRole = role === "signed-out" ? null : (role as Role)

        for (const path of paths) {
            const response = await request.get(path, {
                maxRedirects: 0,
                headers: cookie ? { cookie: `authjs.session-token=${cookie}` } : {},
            })
            if (isPageAllowed(path, tableRole)) {
                // 200 also for /salary: its redirect to the calculator happens
                // while the page streams, as before the redesign.
                expect(response.status(), `${path} as ${role}`).toBe(200)
            } else {
                expect(response.status(), `${path} as ${role}`).toBe(307)
                expect(new URL(response.headers().location, "http://x").pathname, `${path} as ${role}`).toBe("/")
            }
        }
    })
}
