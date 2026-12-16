"use client"

import { createContext, useContext } from "react"

export interface Shell {
    // Whether the page header offers Cetak: ADMIN and STAFF only, as before.
    canPrint: boolean
}

const ShellContext = createContext<Shell>({ canPrint: false })

export const ShellProvider = ShellContext.Provider

export function useShell(): Shell {
    return useContext(ShellContext)
}
