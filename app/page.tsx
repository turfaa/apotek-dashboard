import { auth } from "@/lib/auth"
import { homepage } from "@/lib/navigation"

export default async function Home(): Promise<React.ReactElement> {
    const session = await auth()
    // Without the leading slash, for the import path below.
    const home = homepage(session?.user?.role).slice(1)

    // The homepage depends on the user's role, so load that page's module on demand.
    // While it loads, app/loading.tsx is shown.
    const { default: Homepage } = await import(`@/app/${home}/page`)

    return <Homepage />
}
