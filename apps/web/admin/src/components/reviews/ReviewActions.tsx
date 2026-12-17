"use client"

import { useState } from "react"
import { Check, MessageSquareMore, Play, X } from "lucide-react"
import { useTranslations } from "next-intl"
import type { ClaimReviewDetail } from "@hawaleak/types"
import { Button, Card, CardContent, Field, Input, Textarea, useToast } from "@hawaleak/ui"
import {
  approveClaim,
  rejectClaim,
  requestMoreInfo,
  startReview,
  type ReviewActionResult,
  type ReviewErrorCode,
} from "@/lib/actions/reviews"
import { InlineAlert } from "../ui/InlineAlert"
import { useConfirm } from "../ui/useConfirm"
import { OPEN_STATUSES, useLocalName } from "./parts"

type Panel = "info" | "reject" | null

/** The review actions valid for the claim's current status (the server still checks). */
export function ReviewActions({ detail, onChange }: { detail: ClaimReviewDetail; onChange: (d: ClaimReviewDetail) => void }) {
  const t = useTranslations("reviews.actions")
  const te = useTranslations("reviews.errors")
  const toast = useToast()
  const name = useLocalName()
  const { confirm, dialog } = useConfirm()
  const [panel, setPanel] = useState<Panel>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<ReviewErrorCode | null>(null)
  const [infoText, setInfoText] = useState("")
  const [approveNote, setApproveNote] = useState("")
  const [reason, setReason] = useState("")
  const [duplicate, setDuplicate] = useState("")

  const { status } = detail
  if (!OPEN_STATUSES.includes(status)) return null
  const canStart = status === "PENDING"
  const needsPhone = detail.place.phone !== null && detail.phoneCheck !== "CONFIRMED" && detail.kind === "claim"

  const run = async (call: () => Promise<ReviewActionResult>, done: string) => {
    setBusy(true)
    setError(null)
    const res = await call()
    setBusy(false)
    if (!res.ok) return setError(res.code)
    onChange(res.detail)
    setPanel(null)
    setInfoText("")
    setReason("")
    setDuplicate("")
    setApproveNote("")
    toast({ title: t(done as Parameters<typeof t>[0]), tone: "success" })
  }

  const approve = async () => {
    const ok = await confirm({
      title: t("approveConfirmTitle"),
      description: t("approveConfirm", { place: name(detail.place) }),
      confirmLabel: t("approve"),
    })
    if (ok) await run(() => approveClaim(detail.id, approveNote), "approved")
  }

  const open = (p: Panel) => {
    setError(null)
    setPanel(panel === p ? null : p)
  }

  return (
    <Card>
      <CardContent className="space-y-4 pt-6">
        <h2 className="text-lg font-semibold text-ink">{t("title")}</h2>
        <div className="flex flex-wrap gap-2">
          {canStart && (
            <Button variant="secondary" onClick={() => run(() => startReview(detail.id), "started")} disabled={busy}>
              <Play aria-hidden />
              {t("start")}
            </Button>
          )}
          <Button variant="secondary" onClick={() => open("info")} disabled={busy}>
            <MessageSquareMore aria-hidden />
            {t("moreInfo")}
          </Button>
          <Button onClick={approve} disabled={busy || needsPhone}>
            <Check aria-hidden />
            {t("approve")}
          </Button>
          <Button variant="destructive" onClick={() => open("reject")} disabled={busy}>
            <X aria-hidden />
            {t("reject")}
          </Button>
        </div>
        {needsPhone && <p className="text-[13px] text-closing-soon">{t("approveBlocked")}</p>}

        <Field label={t("approveNote")} helper={t("optional")}>
          <Input value={approveNote} onChange={(e) => setApproveNote(e.target.value)} maxLength={500} />
        </Field>

        {panel === "info" && (
          <div className="space-y-3 rounded-md border border-separator p-4">
            <Field label={t("moreInfoLabel")} helper={t("moreInfoHelp")} required>
              <Textarea value={infoText} onChange={(e) => setInfoText(e.target.value)} maxLength={500} />
            </Field>
            <Button onClick={() => run(() => requestMoreInfo(detail.id, infoText), "infoSent")} loading={busy} disabled={!infoText.trim()}>
              {t("send")}
            </Button>
          </div>
        )}

        {panel === "reject" && (
          <div className="space-y-3 rounded-md border border-separator p-4">
            <Field label={t("rejectReason")} helper={t("rejectHelp")} required>
              <Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} />
            </Field>
            {detail.dismissedMatches.length > 0 && (
              <fieldset className="space-y-1.5">
                <legend className="text-sm font-medium text-ink">{t("duplicateOf")}</legend>
                {detail.dismissedMatches.map((m) => (
                  <label key={m.id} className="flex items-center gap-2 text-sm">
                    <input type="radio" name="duplicate" checked={duplicate === m.id} onChange={() => setDuplicate(m.id)} />
                    {name(m)}
                  </label>
                ))}
                {duplicate && (
                  <Button variant="plain" size="sm" onClick={() => setDuplicate("")}>
                    {t("clearDuplicate")}
                  </Button>
                )}
              </fieldset>
            )}
            <Field label={t("duplicateId")} helper={t("duplicateHelp")}>
              <Input ltr value={duplicate} onChange={(e) => setDuplicate(e.target.value)} />
            </Field>
            <Button variant="destructive" onClick={() => run(() => rejectClaim(detail.id, reason, duplicate), "rejected")} loading={busy} disabled={!reason.trim()}>
              {t("rejectConfirm")}
            </Button>
          </div>
        )}

        {error && <InlineAlert>{te(error)}</InlineAlert>}
      </CardContent>
      {dialog}
    </Card>
  )
}
