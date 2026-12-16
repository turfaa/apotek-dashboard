"use client"

import { Role } from "@/lib/api/auth"
import { usePrintMode } from "@/lib/print-mode"
import { useHydrated } from "@/lib/use-hydrated"
import { useEffect } from "react"

// ?print=true prints the page once it has loaded, then leaves print mode.
// Only ADMIN and STAFF may print (see usePrintMode).
//
// The shell hydrates before the page has streamed in (app/loading.tsx shows
// first), so this waits for the page:
// 1. the window's load event, which fires once the server has sent every
//    Suspense boundary of the page;
// 2. then until React has swapped the streamed content in for the loading
//    fallbacks: until then it sits in hidden `S:` segments (React throttles
//    these reveals, so they can land after the load event);
// 3. and until client components that load in the browser (e.g. Buat
//    Pesanan's table, read from localStorage) no longer show a loading
//    indicator marked aria-busy="true".
// Printing goes ahead after MAX_WAIT_MS regardless, so it never hangs.
const MAX_WAIT_MS = 5000

function contentPending(): boolean {
    return (
        document.querySelector('div[hidden][id^="S:"]') !== null ||
        document.querySelector('main [aria-busy="true"]') !== null
    )
}

export default function PrintTrigger({ role }: { role?: Role }): null {
    const { isPrintMode, setPrintMode } = usePrintMode(role ?? Role.GUEST)
    const hydrated = useHydrated()

    useEffect(() => {
        if (!isPrintMode || !hydrated) {
            return
        }

        let frame = 0
        let start = 0
        const waitForContent = (now: number) => {
            start ||= now
            if (contentPending() && now - start < MAX_WAIT_MS) {
                frame = requestAnimationFrame(waitForContent)
                return
            }
            // One more frame, so the revealed content is painted.
            frame = requestAnimationFrame(() => {
                window.print()
                setPrintMode(false)
            })
        }
        const onLoad = () => {
            frame = requestAnimationFrame(waitForContent)
        }

        if (document.readyState === "complete") {
            onLoad()
        } else {
            window.addEventListener("load", onLoad, { once: true })
        }

        return () => {
            window.removeEventListener("load", onLoad)
            cancelAnimationFrame(frame)
        }
    }, [isPrintMode, setPrintMode, hydrated])

    return null
}
