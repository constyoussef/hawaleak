"use client"

import { useState } from "react"
import { AlertTriangle, ExternalLink } from "lucide-react"
import { useTranslations } from "next-intl"
import type { ClaimReviewDetail as Detail } from "@hawaleak/types"
import { Badge, Card, CardContent } from "@hawaleak/ui"
import { Link, useRouter } from "@/i18n/navigation"
import { EvidencePanel } from "./EvidencePanel"
import { PhoneCheckPanel } from "./PhoneCheckPanel"
import { ReviewActions } from "./ReviewActions"
import { ReviewHistory } from "./ReviewHistory"
import {
  Age,
  BusinessStatusBadge,
  ChannelBadge,
  ClaimStatusBadge,
  VerificationBadge,
  mapLink,
  useDateTime,
  useLocalName,
} from "./parts"

function Text({ label, value }: { label: string; value: string | null }) {
  if (!value) return null
  return (
    <div>
      <dt className="text-ink-2">{label}</dt>
      <dd className="whitespace-pre-line text-ink">{value}</dd>
    </div>
  )
}

/** The whole review page; holds the latest detail so every action shows the refreshed state. `businessSlot` is the server-rendered business panel. */
export function ReviewDetail({ initial, businessSlot }: { initial: Detail; businessSlot: React.ReactNode }) {
  const t = useTranslations("reviews")
  const name = useLocalName()
  const dateTime = useDateTime()
  const router = useRouter()
  const [detail, setDetail] = useState(initial)
  // An action can change the business too (approve), so refresh the server-fed panel.
  const update = (d: Detail) => {
    setDetail(d)
    router.refresh()
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="space-y-4 pt-6">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="brand">{t(detail.kind === "draft" ? "kind.draft" : "kind.claim")}</Badge>
            <ClaimStatusBadge status={detail.status} />
            <ChannelBadge channel={detail.channel} />
          </div>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-ink-2">{t("detail.place")}</dt>
              <dd className="font-medium text-ink">
                {name(detail.place)}
                <span className="ms-2 text-ink-2">{name(detail.place.area)}</span>
              </dd>
            </div>
            <div>
              <dt className="text-ink-2">{t("detail.business")}</dt>
              <dd className="flex flex-wrap items-center gap-2 font-medium text-ink">
                {name(detail.business)}
                <BusinessStatusBadge status={detail.business.status} />
                <VerificationBadge status={detail.business.verification} />
              </dd>
            </div>
            <div>
              <dt className="text-ink-2">{t("detail.claimant")}</dt>
              <dd className="font-medium tabular-nums text-ink" dir="ltr">{detail.claimant.phoneMasked}</dd>
            </div>
            <div>
              <dt className="text-ink-2">{t("detail.created")}</dt>
              <dd className="text-ink">{dateTime(detail.createdAt)} (<Age iso={detail.createdAt} />)</dd>
            </div>
            <Text label={t("detail.note")} value={detail.note} />
            <Text label={t("detail.infoRequest")} value={detail.infoRequest} />
            <Text label={t("detail.reason")} value={detail.reason} />
            {detail.decidedAt && (
              <div>
                <dt className="text-ink-2">{t("detail.decided")}</dt>
                <dd className="text-ink">
                  {dateTime(detail.decidedAt)}
                  {detail.decidedBy && <span className="ms-2 text-ink-2" dir="ltr">{detail.decidedBy.email ?? detail.decidedBy.id}</span>}
                </dd>
              </div>
            )}
          </dl>
        </CardContent>
      </Card>

      {detail.kind === "draft" && detail.dismissedMatches.length > 0 && (
        <Card className="border-closing-soon/40">
          <CardContent className="space-y-3 pt-6">
            <h2 className="flex items-center gap-2 text-lg font-semibold text-closing-soon">
              <AlertTriangle aria-hidden className="size-5" />
              {t("dismissed.title")}
            </h2>
            <p className="text-sm text-ink-2">{t("dismissed.warning")}</p>
            <ul className="divide-y divide-separator rounded-md border border-separator">
              {detail.dismissedMatches.map((m) => (
                <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm">
                  <span className="font-medium text-ink">{name(m)}</span>
                  <a href={mapLink(m.lat, m.lng)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-brand-text hover:underline">
                    <span dir="ltr" className="tabular-nums">{m.lat.toFixed(5)}, {m.lng.toFixed(5)}</span>
                    <ExternalLink aria-hidden className="size-3.5" />
                    <span className="sr-only">{t("evidence.openMap")}</span>
                  </a>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {detail.transferId && (
        <Card className="border-closing-soon/40">
          <CardContent className="space-y-1 pt-6 text-sm">
            <h2 className="flex items-center gap-2 text-lg font-semibold text-closing-soon">
              <AlertTriangle aria-hidden className="size-5" />
              {t("transfer.title")}
            </h2>
            <p className="text-ink-2">{t("transfer.body")}</p>
            <Link href={`/transfers/${detail.transferId}`} className="font-medium text-brand-text hover:underline">{t("transfer.open")}</Link>
          </CardContent>
        </Card>
      )}

      <ReviewActions detail={detail} onChange={update} />
      <PhoneCheckPanel detail={detail} onChange={update} />
      <EvidencePanel detail={detail} />

      {detail.otherOpenClaims.length > 0 && (
        <Card>
          <CardContent className="space-y-3 pt-6">
            <h2 className="text-lg font-semibold text-ink">{t("others.title")}</h2>
            <ul className="divide-y divide-separator rounded-md border border-separator">
              {detail.otherOpenClaims.map((o) => (
                <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm">
                  <Link href={`/reviews/${o.id}`} className="font-medium text-brand-text hover:underline">
                    <span dir="ltr" className="tabular-nums">{o.claimant.phoneMasked}</span>
                  </Link>
                  <span className="flex items-center gap-2 text-ink-2">
                    <ClaimStatusBadge status={o.status} />
                    <Age iso={o.createdAt} />
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {businessSlot}

      <Card>
        <CardContent className="space-y-3 pt-6">
          <h2 className="text-lg font-semibold text-ink">{t("history.title")}</h2>
          <ReviewHistory events={detail.history} />
        </CardContent>
      </Card>
    </div>
  )
}
