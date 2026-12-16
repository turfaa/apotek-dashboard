"use client"

import Logo from "@/app/icon.png"
import { Button } from "@/components/ui/button"
import { Role } from "@/lib/api/auth"
import { roleLabel } from "@/lib/sidebar-state"
import { signIn, signOut } from "next-auth/react"
import Image from "next/image"
import Link from "next/link"

export interface PublicUser {
    name?: string | null
    email?: string | null
    role?: Role
}

// The header for everyone without a sidebar: signed out, RESELLER and
// accounts without a role (FR-2).
export default function PublicHeader({
    user,
}: {
    user: PublicUser | null
}): React.ReactElement {
    return (
        <header className="bg-sidebar print:hidden">
            <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 md:px-10">
                <Link href="/" className="rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <Image src={Logo} alt="Apotek Aulia Farma" width={44} height={44} priority />
                </Link>

                {user ? (
                    <div className="flex min-w-0 items-center gap-3">
                        <div className="flex min-w-0 flex-col text-right">
                            <span className="truncate text-sm font-semibold">
                                {user.name ?? user.email}
                            </span>
                            <span className="text-xs text-muted-foreground">
                                {roleLabel(user.role)}
                            </span>
                        </div>
                        <Button variant="ghost" className="h-11" onClick={() => signOut()}>
                            Keluar
                        </Button>
                    </div>
                ) : (
                    <Button className="h-11 rounded-full px-5" onClick={() => signIn("google")}>
                        Masuk
                    </Button>
                )}
            </div>
        </header>
    )
}
