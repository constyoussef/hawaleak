"use client"

import type {
  BusinessStatus,
  ClaimPhoneCheck,
  ClaimStatus,
  ClaimWarning,
  VerificationStatus,
} from "@hawaleak/types"
import { useFormatter, useLocale, useTranslations } from "next-intl"
import { Badge, type BadgeProps } from "@hawaleak/ui"

type Tone = NonNullable<BadgeProps["tone"]>

const CLAIM_TONES: Record<ClaimStatus, Tone> = {
  PENDING: "warning",
  UNDER_REVIEW: "info",
  MORE_INFO_REQUIRED: "warning",
  APPROVED: "success",
  REJECTED: "danger",
  WITHDRAWN: "neutral",
}
const BUSINESS_TONES: Record<BusinessStatus, Tone> = { DRAFT: "neutral", ACTIVE: "success", SUSPENDED: "danger", ARCHIVED: "outline" }
const VERIFICATION_TONES: Record<VerificationStatus, Tone> = { UNVERIFIED: "neutral", PENDING: "warning", VERIFIED: "success", REJECTED: "danger" }
const PHONE_TONES: Record<ClaimPhoneCheck, Tone> = { NOT_DONE: "neutral", CONFIRMED: "success", NO_ANSWER: "warning", DENIED: "danger" }

export const OPEN_STATUSES: ClaimStatus[] = ["PENDING", "UNDER_REVIEW", "MORE_INFO_REQUIRED"]

/** The Arabic name for `ar`, falling back to the base name. */
export function useLocalName() {
  const locale = useLocale()
  return (n: { name: string; nameAr: string | null }) => (locale === "ar" ? n.nameAr || n.name : n.name)
}

export function ClaimStatusBadge({ status }: { status: ClaimStatus }) {
  const t = useTranslations("reviews.claimStatus")
  return <Badge tone={CLAIM_TONES[status]}>{t(status)}</Badge>
}

export function BusinessStatusBadge({ status }: { status: BusinessStatus }) {
  const t = useTranslations("reviews.businessStatus")
  return <Badge tone={BUSINESS_TONES[status]}>{t(status)}</Badge>
}

export function VerificationBadge({ status }: { status: VerificationStatus }) {
  const t = useTranslations("reviews.verification")
  return <Badge tone={VERIFICATION_TONES[status]}>{t(status)}</Badge>
}

export function PhoneCheckBadge({ value }: { value: ClaimPhoneCheck }) {
  const t = useTranslations("reviews.phoneCheck")
  return <Badge tone={PHONE_TONES[value]}>{t(value)}</Badge>
}

export function ChannelBadge({ channel }: { channel: "CARD" | "ONLINE" }) {
  const t = useTranslations("reviews.channel")
  return <Badge tone="outline">{t(channel)}</Badge>
}

export function WarningBadges({ warnings }: { warnings: ClaimWarning[] }) {
  const t = useTranslations("reviews.warning")
  if (warnings.length === 0) return <span className="text-ink-3">—</span>
  return (
    <span className="flex flex-wrap gap-1">
      {warnings.map((w) => (
        <Badge key={w} tone="warning">
          {t(w)}
        </Badge>
      ))}
    </span>
  )
}

/** Absolute date and time in Cairo time, the same on server and client. */
export function useDateTime() {
  const format = useFormatter()
  return (iso: string) => format.dateTime(new Date(iso), { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Cairo" })
}

/** "3 days ago"; suppressHydrationWarning because the clock differs between server and browser. */
export function Age({ iso }: { iso: string }) {
  const format = useFormatter()
  return <span suppressHydrationWarning>{format.relativeTime(new Date(iso))}</span>
}

export function mapLink(lat: number, lng: number) {
  return `https://www.google.com/maps?q=${lat},${lng}`
}
