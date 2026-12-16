import "@/app/globals.css"
import AppShell from "@/app/app-shell"
import { GeistSans } from "geist/font/sans"
import { Toaster } from "@/components/ui/sonner"
import type { Metadata, Viewport } from "next"
import React from "react"
import { NuqsAdapter } from "nuqs/adapters/next/app"

// export const fetchCache = 'default-cache'

export const metadata: Metadata = {
    title: {
        default: "Apotek Aulia Farma",
        template: "%s | Apotek Aulia Farma",
    },
    description: "Website Apotek Aulia Farma.",
    applicationName: "Apotek Aulia Farma",
    generator: "Next.js",
    authors: [{ name: "Turfa Auliarachman", url: "https://github.com/turfaa" }],
    creator: "Turfa Auliarachman",
    publisher: "Turfa Auliarachman",
    formatDetection: {
        telephone: true,
        date: true,
        address: true,
        email: true,
        url: true,
    },
    metadataBase: new URL("https://auliafarma.co.id"),
    manifest: "/manifest.json",
    twitter: {
        card: "summary_large_image",
        title: "Apotek Aulia Farma",
        description: "Website untuk Apotek Aulia Farma.",
        site: "@turfaul",
        creator: "@turfaul",
        images: ["/icon.png"],
    },
}

export const viewport: Viewport = {
    width: "device-width",
    initialScale: 1,
    maximumScale: 1,
    userScalable: false,
    themeColor: "#ffffff",
}

export default function RootLayout({
    children,
}: {
    children: React.ReactNode
}) {
    return (
        <html lang="id" className="h-full">
            <body className={GeistSans.className}>
                <NuqsAdapter>
                    {/* Not in a Suspense boundary: reading the session is quick,
                        the first paint is then always the right frame (FR-10),
                        and pages keep real redirect and 404 statuses. */}
                    <AppShell>{children}</AppShell>
                </NuqsAdapter>
                <Toaster closeButton />
            </body>
        </html>
    )
}
