import { Metadata } from "next"
import { Suspense } from "react"
import TokensTable, { TokensTableFallback } from "./table"
import { CreateTokenDialog } from "./create-token-dialog"
import { RefreshTokensButton } from "./refresh-tokens-button"
import { DeleteExpiredTokensButton } from "./delete-expired-tokens-button"
import { PageHeader } from "@/components/page-header"

export const metadata: Metadata = {
    title: "Token Vmedis",
    description: "Kelola token akses API",
}

export default async function TokensPage(): Promise<React.ReactElement> {
    return (
        <main className="p-4 md:p-10 mx-auto max-w-7xl">
            <PageHeader
                title="Token Vmedis"
                description="Kelola token akses API di sini."
                actions={
                    <>
                        <RefreshTokensButton />
                        <DeleteExpiredTokensButton />
                        <CreateTokenDialog />
                    </>
                }
            />

            <div className="md:rounded-md md:border">
                <Suspense fallback={<TokensTableFallback />}>
                    <TokensTable />
                </Suspense>
            </div>
        </main>
    )
}
