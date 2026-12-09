"use client"

import { useSyncExternalStore } from "react"

/** Whether the media query matches; false on the server. */
export function useMediaQuery(query: string): boolean {
    return useSyncExternalStore(
        (onChange) => {
            const list = window.matchMedia(query)
            list.addEventListener("change", onChange)
            return () => list.removeEventListener("change", onChange)
        },
        () => window.matchMedia(query).matches,
        () => false,
    )
}

/** Phones, below Tailwind's `sm` breakpoint. */
export function useIsPhone(): boolean {
    return useMediaQuery("(max-width: 639px)")
}
