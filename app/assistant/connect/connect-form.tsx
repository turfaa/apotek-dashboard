"use client"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card"
import type { ConnectRequest } from "@/lib/api/assistant"
import { TriangleAlert } from "lucide-react"
import { useState } from "react"

type Access = "read" | "read_write"

const choices: { value: Access; label: string; description: string }[] = [
    {
        value: "read",
        label: "Baca saja",
        description: "Asisten hanya dapat melihat data.",
    },
    {
        value: "read_write",
        label: "Baca dan ubah",
        description: "Asisten juga dapat meminta perubahan. Perubahan berisiko tetap harus Anda setujui.",
    },
]

function startedAgo(createdAt: string): string {
    const started = new Date(createdAt).getTime()
    if (Number.isNaN(started)) return "-"
    const minutes = Math.max(0, Math.round((Date.now() - started) / 60_000))
    return minutes < 1 ? "kurang dari semenit yang lalu" : `${minutes} menit yang lalu`
}

export function ConnectForm({ request }: { request: ConnectRequest }): React.ReactElement {
    const [access, setAccess] = useState<Access>("read")
    // Offer only what the assistant asked for: apotek-mcp never grants more.
    const offered = request.requestedScopes.includes("apotek.write")
        ? choices
        : choices.filter((c) => c.value === "read")
    // Off by default (FR-23), and offered only if the assistant asked for it.
    const [payroll, setPayroll] = useState(false)
    // Off by default too, and offered only if the assistant asked for it.
    const [explorer, setExplorer] = useState(false)
    const [busy, setBusy] = useState<"approve" | "refuse" | null>(null)
    const [error, setError] = useState<string | null>(null)

    async function decide(decision: "approve" | "refuse"): Promise<void> {
        setBusy(decision)
        setError(null)
        try {
            const res = await fetch(`/api/assistant/connect/${encodeURIComponent(request.id)}`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(
                    decision === "approve"
                        ? {
                            decision,
                            access,
                            payroll: request.payrollOffered && payroll,
                            explorer: request.explorerOffered && explorer,
                        }
                        : { decision },
                ),
            })
            const body = await res.json().catch(() => null)
            if (!res.ok) {
                setError(
                    body?.message ??
                        (res.status === 401
                            ? "Hanya admin yang dapat menghubungkan asisten. Keluar lalu masuk lagi jika Anda baru dijadikan admin."
                            : "Gagal menyimpan keputusan. Coba lagi."),
                )
                setBusy(null)
                return
            }
            const next = new URL(body.redirectTo)
            if (next.protocol !== "https:" && next.hostname !== "localhost") {
                throw new Error("unexpected redirect")
            }
            // Back to the authorization server, which returns to the assistant.
            window.location.assign(next.toString())
        } catch {
            setError("Gagal menyimpan keputusan. Coba lagi.")
            setBusy(null)
        }
    }

    return (
        <Card>
            <CardHeader className="gap-1">
                <h1 className="text-lg font-semibold leading-tight">
                    Hubungkan {request.client.name}?
                </h1>
                <p className="text-sm text-muted-foreground">
                    Aplikasi ini meminta akses ke data Apotek Aulia Farma atas nama Anda.
                </p>
            </CardHeader>

            <CardContent className="flex flex-col gap-5">
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
                    <dt className="text-muted-foreground">Aplikasi</dt>
                    <dd>
                        {request.client.name}{" "}
                        <span className="text-muted-foreground">
                            (identitas diperiksa di {request.client.host})
                        </span>
                    </dd>
                    <dt className="text-muted-foreground">Kembali ke</dt>
                    <dd className="break-all">{request.redirectHost}</dd>
                    <dt className="text-muted-foreground">Akun</dt>
                    <dd className="break-all">{request.account.email}</dd>
                    <dt className="text-muted-foreground">Dimulai</dt>
                    <dd suppressHydrationWarning>{startedAgo(request.createdAt)}</dd>
                </dl>

                <p className="text-sm font-medium">
                    Setujui hanya jika Anda sendiri yang baru saja menekan Hubungkan di{" "}
                    {request.client.name}, di browser ini. Jangan setujui tautan yang dikirim
                    orang lain.
                </p>

                {request.localRedirect && (
                    <Alert>
                        <TriangleAlert className="h-4 w-4" />
                        <AlertTitle>Kembali ke program di komputer ini</AlertTitle>
                        <AlertDescription>
                            Akses akan diberikan ke program yang berjalan di komputer yang
                            membuka halaman ini, misalnya Claude Code. Lanjutkan hanya jika Anda
                            sendiri yang baru saja memulai koneksi ini dari komputer ini.
                        </AlertDescription>
                    </Alert>
                )}

                <fieldset className="flex flex-col gap-2">
                    <legend className="mb-2 text-sm font-medium">Akses</legend>
                    {offered.map((choice) => (
                        <label
                            key={choice.value}
                            className="flex min-h-11 cursor-pointer items-start gap-3 rounded-md border p-3 has-[:checked]:border-primary"
                        >
                            <input
                                type="radio"
                                name="access"
                                value={choice.value}
                                checked={access === choice.value}
                                onChange={() => setAccess(choice.value)}
                                className="mt-1"
                            />
                            <span className="flex flex-col">
                                <span className="text-sm font-medium">{choice.label}</span>
                                <span className="text-sm text-muted-foreground">
                                    {choice.description}
                                </span>
                            </span>
                        </label>
                    ))}
                </fieldset>

                {request.payrollOffered && (
                    <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-md border p-3 has-[:checked]:border-primary">
                        <input
                            type="checkbox"
                            name="payroll"
                            checked={payroll}
                            onChange={(e) => setPayroll(e.target.checked)}
                            className="mt-1"
                        />
                        <span className="flex flex-col">
                            <span className="text-sm font-medium">
                                Sertakan gaji, jurnal, dan rekening bank
                            </span>
                            <span className="text-sm text-muted-foreground">
                                Asisten dapat melihat gaji dan bonus karyawan, jurnal keuangan, serta
                                nomor rekening bank karyawan dan supplier. Tanpa ini, data tersebut
                                tidak ditampilkan.
                            </span>
                        </span>
                    </label>
                )}

                {request.explorerOffered && (
                    <div className="flex flex-col gap-2">
                        <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-md border p-3 has-[:checked]:border-primary">
                            <input
                                type="checkbox"
                                name="explorer"
                                checked={explorer}
                                onChange={(e) => setExplorer(e.target.checked)}
                                className="mt-1"
                            />
                            <span className="flex flex-col">
                                <span className="text-sm font-medium">Sertakan Riset Vmedis</span>
                                <span className="text-sm text-muted-foreground">
                                    Asisten dapat mencari halaman Vmedis dan memanggil endpoint-nya
                                    secara langsung, misalnya untuk menulis PRD. Panggilan yang
                                    mengubah data tetap harus Anda setujui satu per satu.
                                </span>
                            </span>
                        </label>
                        {explorer && (
                            <Alert variant="destructive">
                                <TriangleAlert className="h-4 w-4" />
                                <AlertTitle>Data apa pun di Vmedis dapat terbaca</AlertTitle>
                                <AlertDescription>
                                    Jawaban Vmedis tidak disaring: bisa berisi nama pasien, gaji,
                                    jurnal keuangan, dan nomor rekening bank. Semuanya dikirim ke
                                    penyedia AI. Centang hanya jika Anda memang sedang meneliti
                                    Vmedis, dan putuskan koneksi setelah selesai.
                                </AlertDescription>
                            </Alert>
                        )}
                    </div>
                )}

                <p className="text-sm text-muted-foreground">
                    Isi pertanyaan Anda dan data yang dibaca asisten dikirim ke penyedia AI.
                    Anda dapat memutuskan koneksi kapan saja di Pengaturan → Asisten AI.
                </p>

                {error && (
                    <p role="alert" className="text-sm text-destructive">
                        {error}
                    </p>
                )}
            </CardContent>

            <CardFooter className="flex flex-wrap justify-end gap-2">
                <Button
                    variant="outline"
                    className="h-11"
                    disabled={busy !== null}
                    onClick={() => decide("refuse")}
                >
                    {busy === "refuse" ? "Menolak..." : "Tolak"}
                </Button>
                <Button className="h-11" disabled={busy !== null} onClick={() => decide("approve")}>
                    {busy === "approve" ? "Menghubungkan..." : "Hubungkan"}
                </Button>
            </CardFooter>
        </Card>
    )
}
