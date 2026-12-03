"use client"

import { useState, useTransition } from "react"
import { KeyRound, Printer } from "lucide-react"
import { useTranslations } from "next-intl"
import { issueClaimCode } from "@/lib/actions/claims"

/** Arabic card text, passed from the server page (always Arabic, any admin locale). */
export type ClaimCardMessages = Record<string, string>

interface ClaimCardSectionProps {
  placeId: string
  placeName: string
  claimed: boolean
  card: ClaimCardMessages
}

function formatDate(iso: string) {
  const d = new Date(iso)
  const dd = String(d.getDate()).padStart(2, "0")
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  return `${dd}/${mm}/${d.getFullYear()}`
}

export function ClaimCardSection({ placeId, placeName, claimed, card }: ClaimCardSectionProps) {
  const t = useTranslations("claim")
  // In memory only: never persisted, gone when the user leaves the page.
  const [issued, setIssued] = useState<{ code: string; expiresAt: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const issue = () => {
    if (claimed && !window.confirm(t("confirmNew"))) return
    setError(null)
    startTransition(async () => {
      const res = await issueClaimCode(placeId)
      if (res.ok) setIssued({ code: res.code, expiresAt: res.expiresAt })
      else setError(`${t("error")} (${res.error})`)
    })
  }

  return (
    <>
      <section className="rounded-xl border border-border bg-card p-4 space-y-3 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 font-semibold text-foreground">
              <KeyRound size={18} />
              {t("title")}
            </h3>
            <p className="text-sm text-muted-foreground">
              {claimed ? t("claimed") : t("unclaimed")}
            </p>
          </div>
          <button
            type="button"
            onClick={issue}
            disabled={pending}
            className="rounded-lg border border-border bg-card px-3 py-2 text-sm font-medium text-foreground hover:bg-accent disabled:opacity-50"
          >
            {pending ? t("issuing") : claimed ? t("printNew") : t("print")}
          </button>
        </div>
        {claimed && <p className="text-xs text-destructive">{t("warning")}</p>}
        {error && <p className="text-sm text-destructive">{error}</p>}

        {issued && (
          <div className="space-y-2">
            <p className="rounded-lg border border-border bg-muted p-3 text-sm font-medium text-foreground">
              {t("oneTimeNoteEn")}
              <br />
              <span dir="rtl">{t("oneTimeNoteAr")}</span>
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex items-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground"
              >
                <Printer size={16} />
                {t("printNow")}
              </button>
              <button
                type="button"
                onClick={() => setIssued(null)}
                className="rounded-lg border border-border px-3 py-2 text-sm text-muted-foreground hover:text-foreground"
              >
                {t("dismiss")}
              </button>
            </div>
          </div>
        )}
      </section>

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
