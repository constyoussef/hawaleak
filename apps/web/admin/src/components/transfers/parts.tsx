"use client"

import type { TransferStatus } from "@hawaleak/types"
import { useTranslations } from "next-intl"
import { Badge, type BadgeProps } from "@hawaleak/ui"

const TONES: Record<TransferStatus, NonNullable<BadgeProps["tone"]>> = {
  REQUESTED: "warning",
  ACCEPTED: "info",
  DISPUTED: "danger",
  COMPLETED: "success",
  CANCELLED: "neutral",
}

export const OPEN_TRANSFER_STATUSES: TransferStatus[] = ["REQUESTED", "ACCEPTED", "DISPUTED"]

export function TransferStatusBadge({ status }: { status: TransferStatus }) {
  const t = useTranslations("transfers.status")
  return <Badge tone={TONES[status]}>{t(status)}</Badge>
}
