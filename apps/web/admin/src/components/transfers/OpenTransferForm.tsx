"use client"

import { useState } from "react"
import { useTranslations } from "next-intl"
import { Button, Checkbox, Field, Input, Textarea, useToast } from "@hawaleak/ui"
import { Link } from "@/i18n/navigation"
import { openTransfer, type TransferErrorCode } from "@/lib/actions/transfers"
import { InlineAlert } from "../ui/InlineAlert"

/** D7: the admin opens a transfer when the Owner asks; the recipient then accepts in the app. */
export function OpenTransferForm({ businessId }: { businessId: string }) {
  const t = useTranslations("transfers.open")
  const te = useTranslations("transfers.errors")
  const toast = useToast()
  const [shown, setShown] = useState(false)
  const [phone, setPhone] = useState("")
  const [stays, setStays] = useState(true)
  const [reason, setReason] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<TransferErrorCode | null>(null)
  const [openedId, setOpenedId] = useState<string | null>(null)

  const submit = async () => {
    setBusy(true)
    setError(null)
    const res = await openTransfer({ businessId, toPhone: phone, previousOwnerStays: stays, reason })
    setBusy(false)
    if (!res.ok) return setError(res.code)
    setOpenedId(res.detail.id)
    setShown(false)
    setPhone("")
    setReason("")
    toast({ title: t("done"), tone: "success" })
  }

  return (
    <div className="space-y-3 border-t border-separator pt-4">
      <h3 className="text-base font-semibold text-ink">{t("title")}</h3>
      <p className="text-sm text-ink-2">{t("hint")}</p>
      {openedId && (
        <p className="text-sm">
          <Link href={`/transfers/${openedId}`} className="text-brand-text hover:underline">{t("view")}</Link>
        </p>
      )}
      {!shown ? (
        <Button variant="secondary" onClick={() => setShown(true)}>{t("button")}</Button>
      ) : (
        <div className="space-y-3 rounded-md border border-separator p-4">
          <Field label={t("phone")} helper={t("phoneHelp")} required>
            <Input ltr value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={32} inputMode="tel" />
          </Field>
          <label className="flex items-center gap-2 text-sm text-ink">
            <Checkbox checked={stays} onCheckedChange={(v) => setStays(v === true)} />
            {t("stays")}
          </label>
          <Field label={t("reason")} helper={t("reasonRequired")} required>
            <Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} rows={3} />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button onClick={submit} loading={busy} disabled={!phone.trim() || !reason.trim()}>{t("submit")}</Button>
            <Button variant="plain" onClick={() => setShown(false)} disabled={busy}>{t("hide")}</Button>
          </div>
        </div>
      )}
      {error && <InlineAlert>{te(error)}</InlineAlert>}
    </div>
  )
}
