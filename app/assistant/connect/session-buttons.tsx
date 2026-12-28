"use client"

import { Button } from "@/components/ui/button"
import { signIn, signOut } from "next-auth/react"

// Sign in and come back to the same connect request.
export function SignInButton({ redirectTo }: { redirectTo: string }): React.ReactElement {
    return (
        <Button className="h-11" onClick={() => signIn("google", { redirectTo })}>
            Masuk dengan Google
        </Button>
    )
}

export function SignOutButton({ redirectTo }: { redirectTo: string }): React.ReactElement {
    return (
        <Button variant="outline" className="h-11" onClick={() => signOut({ redirectTo })}>
            Keluar
        </Button>
    )
}
