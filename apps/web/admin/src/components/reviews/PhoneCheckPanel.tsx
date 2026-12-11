"use client"

import { useState } from "react"
import { Phone } from "lucide-react"
import { useTranslations } from "next-intl"
import type { ClaimReviewDetail } from "@hawaleak/types"
import { Button, Card, CardContent, Field, Input, useToast } from "@hawaleak/ui"
import { recordPhoneCheck, type ReviewErrorCode } from "@/lib/actions/reviews"
import { InlineAlert } from "../ui/InlineAlert"
import { OPEN_STATUSES, PhoneCheckBadge } from "./parts"

const RESULTS = ["CONFIRMED", "NO_ANSWER", "DENIED"] as const

/** D1: the officer calls the listed number and records what the person said. */
export function PhoneCheckPanel({ detail, onChange }: { detail: ClaimReviewDetail; onChange: (d: ClaimReviewDetail) => void }) {
  const t = useTranslations("reviews.phone")
  const te = useTranslations("reviews.errors")
  const toast = useToast()
  const [note, setNote] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<ReviewErrorCode | null>(null)
  const phone = detail.place.phone
  const open = OPEN_STATUSES.includes(detail.status)

  const record = async (result: (typeof RESULTS)[number]) => {
    setBusy(true)
    setError(null)
    const res = await recordPhoneCheck(detail.id, result, note)
    setBusy(false)
    if (!res.ok) return setError(res.code)
    onChange(res.detail)
    setNote("")
    toast({ title: t("saved"), tone: "success" })
  }

  return (
    <Card>
      <CardContent className="space-y-4 pt-6">
        <h2 className="flex flex-wrap items-center gap-2 text-lg font-semibold text-ink">
          {t("title")}
          <PhoneCheckBadge value={detail.phoneCheck} />
        </h2>
        {phone ? (
          <p className="text-sm text-ink-2">
            {t("listed")}{" "}
            <a href={`tel:${phone}`} dir="ltr" className="inline-flex items-center gap-1 font-semibold text-brand-text hover:underline">
              <Phone aria-hidden className="size-4" />
              {phone}
            </a>
          </p>
        ) : (
          <p className="text-sm text-ink-2">{t("noListed")}</p>
        )}
        {open && (
          <>
            <Field label={t("note")} helper={t("optional")}>
              <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
            </Field>
            <div className="flex flex-wrap gap-2">
              {RESULTS.map((r) => (
                <Button key={r} variant={r === "CONFIRMED" ? "primary" : "secondary"} onClick={() => record(r)} disabled={busy}>
                  {t(`result.${r}`)}
                </Button>
              ))}
            </div>
          </>
        )}
        {error && <InlineAlert>{te(error)}</InlineAlert>}
      </CardContent>
    </Card>
  )
}
