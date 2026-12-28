import { Metadata } from "next"
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card"
import { Role } from "@/lib/api/auth"
import { getConnectRequest, isRequestId } from "@/lib/api/assistant"
import { auth } from "@/lib/auth"
import { ConnectForm } from "./connect-form"
import { SignInButton, SignOutButton } from "./session-buttons"

export const metadata: Metadata = {
    title: "Hubungkan Asisten AI",
    // Never index or leak connect request IDs through referrers.
    robots: { index: false, follow: false },
    referrer: "no-referrer",
}

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>

// Assistants (Claude, Claude Code, ChatGPT) send the browser here to connect.
// Open to every role (lib/access.ts): it asks to sign in, or explains that
// only admins can connect. apotek-mcp checks the live role again on approval.
export default async function ConnectPage({
    searchParams,
}: {
    searchParams: SearchParams
}): Promise<React.ReactElement> {
    const params = await searchParams
    const id = params.request
    const session = await auth()

    if (!isRequestId(id)) {
        return (
            <Message title="Permintaan tidak valid">
                Tautan ini tidak berisi permintaan untuk menghubungkan asisten. Mulai lagi
                dari aplikasi asisten Anda.
            </Message>
        )
    }

    if (!session?.user?.email) {
        return (
            <Message
                title="Masuk untuk menghubungkan asisten AI"
                action={<SignInButton redirectTo={`/assistant/connect?request=${encodeURIComponent(id)}`} />}
            >
                Sebuah aplikasi asisten AI meminta akses ke data Apotek Aulia Farma. Masuk dengan
                akun Google Anda. Anda akan kembali ke halaman ini.
            </Message>
        )
    }

    const notAdmin = (
        <Message
            title="Hanya admin yang dapat menghubungkan asisten AI"
            action={<SignOutButton redirectTo={`/assistant/connect?request=${encodeURIComponent(id)}`} />}
        >
            Anda masuk sebagai <strong>{session.user.email}</strong>, yang bukan admin. Tidak ada
            akses yang diberikan. Jika Anda baru dijadikan admin, keluar lalu masuk lagi.
        </Message>
    )

    if (session.user.role !== Role.ADMIN) {
        return notAdmin
    }

    const result = await getConnectRequest(id, session)
    if (!result.ok) {
        switch (result.error) {
            case "not_admin":
                return notAdmin
            case "expired":
            case "invalid_request":
                return (
                    <Message title="Permintaan sudah kedaluwarsa atau sudah dipakai">
                        Permintaan ini berlaku 10 menit dan hanya sekali. Mulai lagi dari
                        aplikasi asisten Anda.
                    </Message>
                )
            default:
                return (
                    <Message title="Layanan asisten sedang tidak tersedia">
                        Coba lagi dalam beberapa saat. Jika masih gagal, mulai lagi dari aplikasi
                        asisten Anda.
                    </Message>
                )
        }
    }

    return (
        <main className="mx-auto max-w-xl p-4 md:p-10">
            <ConnectForm request={result.data} />
        </main>
    )
}

function Message({
    title,
    action,
    children,
}: {
    title: string
    action?: React.ReactNode
    children: React.ReactNode
}): React.ReactElement {
    return (
        <main className="mx-auto max-w-xl p-4 md:p-10">
            <Card>
                <CardHeader>
                    <h1 className="text-lg font-semibold leading-tight">{title}</h1>
                    <CardDescription>{children}</CardDescription>
                </CardHeader>
                {action && <CardContent>{action}</CardContent>}
            </Card>
        </main>
    )
}
