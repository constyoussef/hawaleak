"use client"

import { useState } from "react"
import { Copy, KeyRound, UserPlus } from "lucide-react"
import { useFormatter, useTranslations } from "next-intl"
import type { AdminRiderView } from "@hawaleak/types"
import {
  Button, Card, CardContent, CardDescription, CardHeader, CardTitle, EmptyState, Field, Input, Table, TableBody,
  TableCell, TableHead, TableHeader, TableRow, useToast,
} from "@hawaleak/ui"
import { useRouter } from "@/i18n/navigation"
import {
  activateRider, createRider, resetRiderPassword, suspendRider, type DeliveryErrorCode, type DeliveryResult,
} from "@/lib/actions/delivery"
import { InlineAlert } from "../ui/InlineAlert"
import { useConfirm } from "../ui/useConfirm"
import { RiderStatusBadge } from "./parts"

type Credential = { rider: AdminRiderView; oneTimePassword: string }

/** Create form, one-time password notice and the rider table with actions. */
export function RidersPanel({ riders }: { riders: AdminRiderView[] }) {
  const t = useTranslations("riders")
  const format = useFormatter()
  const toast = useToast()
  const router = useRouter()
  const { confirm, dialog } = useConfirm()
  const [phone, setPhone] = useState("")
  const [name, setName] = useState("")
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<DeliveryErrorCode | null>(null)
  // The password lives in this state only; reloading the page loses it for good.
  const [secret, setSecret] = useState<Credential | null>(null)

  const run = async <T,>(key: string, call: () => Promise<DeliveryResult<T>>, onOk: (d: T) => void) => {
    setBusy(key)
    setError(null)
    const res = await call()
    setBusy(null)
    if (!res.ok) return setError(res.code)
    onOk(res.data)
    router.refresh()
  }

  const create = (e: React.FormEvent) => {
    e.preventDefault()
    void run("create", () => createRider(phone, name), (d) => {
      setSecret(d)
      setPhone("")
      setName("")
    })
  }

  const copy = async () => {
    if (!secret) return
    try {
      await navigator.clipboard.writeText(secret.oneTimePassword)
      toast({ title: t("password.copied"), tone: "success" })
    } catch {
      toast({ title: t("password.copyFailed"), tone: "error" })
    }
  }

  const reset = async (r: AdminRiderView) => {
    const ok = await confirm({ title: t("reset.confirmTitle"), description: t("reset.confirm", { name: r.displayName }), confirmLabel: t("reset.button"), destructive: true })
    if (ok) void run(`reset-${r.id}`, () => resetRiderPassword(r.id), setSecret)
  }
  const suspend = async (r: AdminRiderView) => {
    const ok = await confirm({ title: t("suspend.confirmTitle"), description: t("suspend.confirm", { name: r.displayName }), confirmLabel: t("suspend.button"), destructive: true })
    if (ok) void run(`s-${r.id}`, () => suspendRider(r.id, ""), () => toast({ title: t("done.suspended"), tone: "success" }))
  }
  const activate = async (r: AdminRiderView) => {
    const ok = await confirm({ title: t("activate.confirmTitle"), description: t("activate.confirm", { name: r.displayName }), confirmLabel: t("activate.button") })
    if (ok) void run(`a-${r.id}`, () => activateRider(r.id), () => toast({ title: t("done.activated"), tone: "success" }))
  }

  return (
    <div className="space-y-8">
      {secret && (
        <Card className="border-warning/40">
          <CardHeader>
            <CardTitle className="text-base">{t("password.title", { name: secret.rider.displayName })}</CardTitle>
            <CardDescription>{t("password.warning")}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="flex items-center gap-3">
              <code dir="ltr" className="rounded-sm bg-surface-2 px-3 py-2 font-mono text-lg tracking-wider text-ink select-all">{secret.oneTimePassword}</code>
              <Button type="button" variant="secondary" onClick={copy}>
                <Copy aria-hidden />
                {t("password.copy")}
              </Button>
            </p>
            <p className="text-sm text-ink-2">{t("password.phone")} <span dir="ltr" className="tabular-nums">{secret.rider.phone}</span></p>
            <Button type="button" variant="plain" onClick={() => setSecret(null)}>{t("password.done")}</Button>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("create.title")}</CardTitle>
          <CardDescription>{t("create.subtitle")}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={create} className="space-y-4">
            <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
              <Field label={t("create.phone")} required>
                <Input value={phone} onChange={(e) => setPhone(e.target.value)} required inputMode="tel" autoComplete="off" ltr />
              </Field>
              <Field label={t("create.name")} required>
                <Input value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={80} autoComplete="off" />
              </Field>
            </div>
            <Button type="submit" loading={busy === "create"}>
              {busy !== "create" && <UserPlus aria-hidden />}
              {t("create.submit")}
            </Button>
          </form>
        </CardContent>
      </Card>

      {error && <InlineAlert>{t(`errors.${error}`)}</InlineAlert>}

      {riders.length === 0 ? (
        <EmptyState icon={<KeyRound />} title={t("empty")} />
      ) : (
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>{t("table.name")}</TableHead>
              <TableHead>{t("table.phone")}</TableHead>
              <TableHead>{t("table.status")}</TableHead>
              <TableHead>{t("table.available")}</TableHead>
              <TableHead>{t("table.created")}</TableHead>
              <TableHead>{t("table.actions")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {riders.map((r) => (
              <TableRow key={r.id}>
                <TableCell className="font-medium">{r.displayName}</TableCell>
                <TableCell><span dir="ltr" className="tabular-nums">{r.phone ?? "—"}</span></TableCell>
                <TableCell><RiderStatusBadge status={r.status} /></TableCell>
                <TableCell>{t(r.available ? "table.yes" : "table.no")}{r.activeTaskId ? ` (${t("table.onTask")})` : ""}</TableCell>
                <TableCell className="whitespace-nowrap text-[13px] text-ink-2">{format.dateTime(new Date(r.createdAt), { dateStyle: "medium" })}</TableCell>
                <TableCell>
                  {r.status !== "DELETED" ? (
                    <div className="flex flex-wrap gap-2">
                      {r.status !== "ACTIVE" && <Button size="sm" variant="secondary" disabled={busy !== null} onClick={() => activate(r)}>{t("activate.button")}</Button>}
                      {r.status !== "SUSPENDED" && <Button size="sm" variant="secondary" disabled={busy !== null} onClick={() => suspend(r)}>{t("suspend.button")}</Button>}
                      <Button size="sm" variant="secondary" disabled={busy !== null} onClick={() => reset(r)}>{t("reset.button")}</Button>
                    </div>
                  ) : null}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {dialog}
    </div>
  )
}
