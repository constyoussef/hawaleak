"use client"

import { useState } from "react"
import { useTranslations } from "next-intl"
import type { PlatformBusinessDetail } from "@hawaleak/types"
import { Button, Card, CardContent, Field, Textarea, useToast } from "@hawaleak/ui"
import { useRouter } from "@/i18n/navigation"
import { businessAction, type BusinessAction } from "@/lib/actions/businesses"
import { InlineAlert } from "../ui/InlineAlert"
import { OpenTransferForm } from "../transfers/OpenTransferForm"
import { BusinessStatusBadge, VerificationBadge, useDateTime } from "./parts"

/** Which lifecycle buttons make sense now (the API still enforces the transitions). */
function available(b: PlatformBusinessDetail): BusinessAction[] {
  const out: BusinessAction[] = []
  if (b.status === "ACTIVE") out.push("suspend")
  if (b.status === "SUSPENDED") out.push("lift")
  if (b.status !== "ARCHIVED") out.push("archive")
  if (b.status === "ARCHIVED") out.push("restore")
  if (b.status !== "ARCHIVED") out.push(b.hiddenAt ? "unhide" : "hide")
  return out
}
const REASON_REQUIRED: BusinessAction[] = ["suspend", "archive", "hide"]

/** Platform moderation of one business: status, verification, and the lifecycle actions. */
export function BusinessPanel({ business: initial }: { business: PlatformBusinessDetail }) {
  const t = useTranslations("business")
  const router = useRouter()
  const toast = useToast()
  const dateTime = useDateTime()
  const [business, setBusiness] = useState(initial)
  const [action, setAction] = useState<BusinessAction | null>(null)
  const [reason, setReason] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const needsReason = action !== null && REASON_REQUIRED.includes(action)
  const reasonOk = reason.trim().length >= 3

  const submit = async () => {
    if (!action) return
    setBusy(true)
    setError(null)
    const res = await businessAction(business.id, action, business.version, reason)
    setBusy(false)
    if (!res.ok) return setError(t(`errors.${res.code}`))
    setBusiness(res.business)
    toast({ title: t(`done.${action}`), tone: "success" })
    setAction(null)
    setReason("")
    router.refresh()
  }

  return (
    <Card>
      <CardContent className="space-y-4 pt-6">
        <h2 className="text-lg font-semibold text-ink">{t("title")}</h2>
        <div className="flex flex-wrap items-center gap-2">
          <BusinessStatusBadge status={business.status} />
          <VerificationBadge status={business.verification} />
          {business.hiddenAt && <span className="text-sm text-closing-soon">{t("hiddenSince", { date: dateTime(business.hiddenAt), by: business.hiddenBy ?? "" })}</span>}
        </div>
        <div className="flex flex-wrap gap-2">
          {available(business).map((a) => (
            <Button
              key={a}
              variant={a === "suspend" || a === "archive" || a === "hide" ? "destructive" : "secondary"}
              onClick={() => {
                setError(null)
                setAction(action === a ? null : a)
              }}
              disabled={busy}
            >
              {t(`action.${a}`)}
            </Button>
          ))}
        </div>
        {action && (
          <div className="space-y-3 rounded-md border border-separator p-4">
            <p className="text-sm text-ink-2">{t(`hint.${action}`)}</p>
            <Field label={t("reason")} helper={needsReason ? t("reasonRequired") : t("optional")} required={needsReason}>
              <Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} rows={3} />
            </Field>
            <Button onClick={submit} loading={busy} disabled={needsReason ? !reasonOk : false}>
              {t("confirm", { action: t(`action.${action}`) })}
            </Button>
          </div>
        )}
        {error && <InlineAlert>{error}</InlineAlert>}
        {business.owner && <OpenTransferForm businessId={business.id} />}
      </CardContent>
    </Card>
  )
}
