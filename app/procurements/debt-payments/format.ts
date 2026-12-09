// Dates of the Pembayaran Hutang pages, in Asia/Jakarta, the same on the
// server and in the browser.

const dateFormat = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "short",
    year: "numeric",
})

const dateTimeFormat = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
})

// Formats an ISO time, or a YYYY-MM-DD date, as "10 Des 2026".
export function formatDate(value: string): string {
    const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00+07:00`) : new Date(value)
    return dateFormat.format(date)
}

export function formatDateTime(iso: string): string {
    return dateTimeFormat.format(new Date(iso))
}
