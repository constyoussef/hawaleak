"use client"

import { useState, useTransition } from "react"
import { KeyRound, Printer, UserMinus } from "lucide-react"
import { useTranslations } from "next-intl"
import { MAX_PLACE_OWNERS, type PlaceOwnerSummary } from "@hawaleak/types"
import { Badge, Button, Card } from "@hawaleak/ui"
import { issueClaimCode, removePlaceOwner } from "@/lib/actions/claims"
import { useConfirm } from "@/components/ui/useConfirm"

/** Arabic card text, passed from the server page (always Arabic, any admin locale). */
export type ClaimCardMessages = Record<string, string>

interface ClaimCardSectionProps {
  placeId: string
  placeName: string
  /** The owners list; null when the viewer is not an ADMIN (the endpoint is ADMIN-only). */
  owners: PlaceOwnerSummary[] | null
  card: ClaimCardMessages
}

function formatDate(iso: string) {
  const d = new Date(iso)
  const dd = String(d.getDate()).padStart(2, "0")
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  return `${dd}/${mm}/${d.getFullYear()}`
}

export function ClaimCardSection({ placeId, placeName, owners: initialOwners, card }: ClaimCardSectionProps) {
  const t = useTranslations("claim")
  // In memory only: never persisted, gone when the user leaves the page.
  const [issued, setIssued] = useState<{ code: string; expiresAt: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const [owners, setOwners] = useState(initialOwners)
  const [removeError, setRemoveError] = useState<string | null>(null)
  const { confirm, dialog } = useConfirm()

  // Unknown (null) for non-ADMIN staff: don't claim a status we can't see.
  const claimed = owners !== null && owners.length > 0
  const full = owners !== null && owners.length >= MAX_PLACE_OWNERS

  const remove = async (userId: string) => {
    const ok = await confirm({ title: t("confirmRemoveTitle"), description: t("confirmRemove"), confirmLabel: t("remove"), destructive: true })
    if (!ok) return
    setRemoveError(null)
    startTransition(async () => {
      const res = await removePlaceOwner(placeId, userId)
      if (res.ok) setOwners(res.owners)
      else setRemoveError(`${t("removeError")} (${res.error})`)
    })
  }

  const issue = async () => {
    if (claimed) {
      const ok = await confirm({ title: t("confirmNewTitle"), description: t("confirmNew"), confirmLabel: t("printNew") })
      if (!ok) return
    }
    setError(null)
    startTransition(async () => {
      const res = await issueClaimCode(placeId)
      if (res.ok) setIssued({ code: res.code, expiresAt: res.expiresAt })
      else setError(`${t("error")} (${res.error})`)
    })
  }

  return (
    <>
      <Card className="space-y-4 p-5 sm:p-6 print:hidden">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span aria-hidden className="inline-flex size-10 shrink-0 items-center justify-center rounded-sm bg-brand-soft text-brand-text">
              <KeyRound className="size-5" />
            </span>
            <div>
              <h2 className="flex flex-wrap items-center gap-2 text-base font-bold text-ink">
                {t("title")}
                {owners !== null && (
                  <Badge tone={claimed ? "success" : "neutral"}>{claimed ? t("claimedBadge") : t("unclaimedBadge")}</Badge>
                )}
              </h2>
              <p className="text-sm text-ink-2">
                {owners === null ? t("ownersUnknown") : claimed ? t("claimed") : t("unclaimed")}
              </p>
            </div>
          </div>
          <Button type="button" variant="secondary" size="sm" onClick={issue} disabled={full} loading={pending && !issued}>
            {pending ? t("issuing") : claimed ? t("printNew") : t("print")}
          </Button>
        </div>
        {owners !== null && (
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-ink">
              {t("ownersTitle", { count: owners.length, max: MAX_PLACE_OWNERS })}
            </h3>
            {owners.length > 0 && (
              <ul className="divide-y divide-separator rounded-md border border-separator">
                {owners.map((o) => (
                  <li key={o.userId} className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-sm">
                    <span className="text-ink">
                      <span dir="ltr" className="font-medium tabular-nums">{o.phoneMasked}</span>
                      <span className="ms-3 text-[13px] text-ink-2">
                        {t("claimedOn")} <span dir="ltr">{formatDate(o.claimedAt)}</span>
                      </span>
                    </span>
                    <Button
                      type="button"
                      variant="plain"
                      size="sm"
                      onClick={() => remove(o.userId)}
                      disabled={pending}
                      className="text-danger hover:bg-danger-soft"
                    >
                      <UserMinus aria-hidden />
                      {t("remove")}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            {removeError && <p role="alert" className="text-sm text-danger">{removeError}</p>}
            {full && <p className="text-[13px] text-ink-2">{t("maxReached")}</p>}
          </div>
        )}
        {claimed && !full && <p className="text-[13px] font-medium text-closing-soon">{t("warning")}</p>}
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}

        {issued && (
          <div className="space-y-3 rounded-md border border-brand-text/30 bg-brand-soft p-4">
            <p className="text-sm font-medium text-ink">
              {t("oneTimeNoteEn")}
              <br />
              <span dir="rtl" lang="ar">{t("oneTimeNoteAr")}</span>
            </p>
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" onClick={() => window.print()}>
                <Printer aria-hidden />
                {t("printNow")}
              </Button>
              <Button type="button" variant="plain" size="sm" onClick={() => setIssued(null)}>
                {t("dismiss")}
              </Button>
            </div>
          </div>
        )}
      </Card>
      {dialog}

      {issued && (
        <div id="claim-card-root" className="hidden print:block">
          <div
            dir="rtl"
            lang="ar"
            className="mx-auto w-[105mm] min-h-[148mm] border-2 border-black bg-white p-6 text-black space-y-4 text-center"
          >
            <p className="text-lg font-bold">{card.brand}</p>
            <p className="text-2xl font-bold">{placeName}</p>
            <div>
              <p className="text-sm">{card.codeLabel}</p>
              <p dir="ltr" className="font-mono text-4xl font-bold tracking-widest">
                {issued.code}
              </p>
              <p className="text-sm">
                {card.expires}: <span dir="ltr">{formatDate(issued.expiresAt)}</span>
              </p>
            </div>
            <div className="text-start space-y-1 text-sm">
              <p className="font-bold">{card.stepsTitle}</p>
              <ol className="list-decimal ps-5 space-y-1">
                <li>{card.step1}</li>
                <li>{card.step2}</li>
                <li>{card.step3}</li>
                <li>{card.step4}</li>
              </ol>
            </div>
            <p className="text-sm font-bold">{card.oneUse}</p>
            <p className="text-sm">{card.lost}</p>
            <p dir="ltr" className="text-xs text-gray-600">
              {card.english}
            </p>
          </div>
        </div>
      )}
    </>
  )
}
