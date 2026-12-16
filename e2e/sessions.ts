import { BrowserContext } from "@playwright/test"
import { encode } from "next-auth/jwt"
import { AUTH_SECRET } from "../playwright.config"

export type TestRole = "admin" | "staff" | "reseller" | "guest" | "signed-out"

export const roles: TestRole[] = ["admin", "staff", "reseller", "guest", "signed-out"]

// The stub API gives an email's local part as its role (scripts/stub-api).
export async function sessionCookie(role: TestRole): Promise<string | null> {
    if (role === "signed-out") return null
    return encode({
        token: { name: `Akun ${role}`, email: `${role}@example.com`, role },
        secret: AUTH_SECRET,
        salt: "authjs.session-token",
    })
}

export async function signIn(context: BrowserContext, baseURL: string, role: TestRole): Promise<void> {
    const value = await sessionCookie(role)
    if (value) {
        await context.addCookies([{ name: "authjs.session-token", value, url: baseURL }])
    }
}
