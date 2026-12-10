"use client"

import { useState, useTransition } from "react"
import { Camera, ExternalLink } from "lucide-react"
import { useTranslations } from "next-intl"
import type { ClaimReviewDetail } from "@hawaleak/types"
import { Button, Card, CardContent } from "@hawaleak/ui"
import { getEvidenceUrl } from "@/lib/actions/reviews"
import { InlineAlert } from "../ui/InlineAlert"
import { WarningBadges, mapLink, useDateTime } from "./parts"

const metres = (n: number | null) => (n === null ? "—" : `${Math.round(n)} m`)

function Point({ label, p }: { label: string; p: { lat: number; lng: number } | null }) {
  const t = useTranslations("reviews.evidence")
  return (
    <div>
      <dt className="text-ink-2">{label}</dt>
      <dd className="font-medium text-ink">
        {p ? (
          <a href={mapLink(p.lat, p.lng)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-brand-text hover:underline">
            <span dir="ltr" className="tabular-nums">{p.lat.toFixed(5)}, {p.lng.toFixed(5)}</span>
            <ExternalLink aria-hidden className="size-3.5" />
            <span className="sr-only">{t("openMap")}</span>
          </a>
        ) : (
          "—"
        )}
      </dd>
    </div>
  )
}

/** Where the claim says it was taken versus the branch, and the photo itself (on request only). */
export function EvidencePanel({ detail }: { detail: ClaimReviewDetail }) {
  const t = useTranslations("reviews.evidence")
  const dateTime = useDateTime()
  const { evidence, place } = detail
  const [url, setUrl] = useState<string | null>(null)
  const [error, setError] = useState(false)
  const [pending, startTransition] = useTransition()

  const show = () => {
    setError(false)
    // Audited on the server: fetched only on this click, never on page load.
    startTransition(async () => {
      const res = await getEvidenceUrl(detail.id)
      if (res.ok) setUrl(res.url)
      else setError(true)
    })
  }

  return (
    <Card>
      <CardContent className="space-y-4 pt-6">
        <h2 className="text-lg font-semibold text-ink">{t("title")}</h2>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <Point label={t("branch")} p={{ lat: place.lat, lng: place.lng }} />
          <Point label={t("gps")} p={evidence.photo} />
          <Point label={t("exif")} p={evidence.exif} />
          <div>
            <dt className="text-ink-2">{t("takenAt")}</dt>
            <dd className="font-medium text-ink">{evidence.takenAt ? dateTime(evidence.takenAt) : "—"}</dd>
          </div>
          <div>
            <dt className="text-ink-2">{t("gpsM")}</dt>
            <dd className="font-medium tabular-nums text-ink">{metres(evidence.gpsM)}</dd>
          </div>
          <div>
            <dt className="text-ink-2">{t("exifM")}</dt>
            <dd className="font-medium tabular-nums text-ink">{metres(evidence.exifM)}</dd>
          </div>
          <div>
            <dt className="text-ink-2">{t("disagreeM")}</dt>
            <dd className="font-medium tabular-nums text-ink">{metres(evidence.disagreeM)}</dd>
          </div>
          <div>
            <dt className="text-ink-2">{t("accuracyM")}</dt>
            <dd className="font-medium tabular-nums text-ink">{metres(evidence.accuracyM)}</dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="mb-1 text-ink-2">{t("warnings")}</dt>
            <dd><WarningBadges warnings={evidence.warnings} /></dd>
          </div>
        </dl>

        {evidence.deleted ? (
          <p className="rounded-md bg-surface-2 px-4 py-3 text-sm text-ink-2">{t("deleted")}</p>
        ) : !evidence.hasPhoto ? (
          <p className="rounded-md bg-surface-2 px-4 py-3 text-sm text-ink-2">{t("noPhoto")}</p>
        ) : url ? (
          <figure className="space-y-2">
            {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL, not optimizable */}
            <img src={url} alt={t("photoAlt")} className="max-h-[480px] w-auto max-w-full rounded-md border border-separator" />
            <figcaption className="text-[13px] text-ink-2">{t("expires")}</figcaption>
          </figure>
        ) : (
          <div className="space-y-2">
            <Button variant="secondary" onClick={show} loading={pending}>
              <Camera aria-hidden />
              {t("show")}
            </Button>
            <p className="text-[13px] text-ink-2">{t("logged")}</p>
          </div>
        )}
        {error && <InlineAlert>{t("error")}</InlineAlert>}
      </CardContent>
    </Card>
  )
}
