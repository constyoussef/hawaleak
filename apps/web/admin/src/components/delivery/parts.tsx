"use client"

import type { DeliveryTaskStatusValue, RiderStatusValue } from "@hawaleak/types"
import { useTranslations } from "next-intl"
import { Badge, type BadgeProps } from "@hawaleak/ui"

type Tone = NonNullable<BadgeProps["tone"]>
const RIDER_TONES: Record<RiderStatusValue, Tone> = { PENDING: "warning", ACTIVE: "success", SUSPENDED: "danger", DELETED: "outline" }
const TASK_TONES: Record<DeliveryTaskStatusValue, Tone> = {
  CREATED: "neutral", SEARCHING_RIDER: "warning", ASSIGNED: "info", UNASSIGNABLE: "danger", AT_PICKUP: "info",
  PICKED_UP: "info", AT_DROPOFF: "info", DELIVERED: "success", FAILED: "danger", RETURNED: "neutral", CANCELLED: "neutral", RELEASED: "neutral",
}

export function RiderStatusBadge({ status }: { status: RiderStatusValue }) {
  const t = useTranslations("riders.status")
  return <Badge tone={RIDER_TONES[status]}>{t(status)}</Badge>
}

export function TaskStatusBadge({ status }: { status: DeliveryTaskStatusValue }) {
  const t = useTranslations("delivery.status")
  return <Badge tone={TASK_TONES[status]}>{t(status)}</Badge>
}
