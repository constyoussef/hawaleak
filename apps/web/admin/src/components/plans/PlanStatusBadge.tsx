import { useTranslations } from "next-intl"
import { Badge } from "@hawaleak/ui"
import type { PlanStatus } from "@/lib/plans/plans-status"
import { STATUS_VIEW } from "./status"

export function PlanStatusBadge({ status }: { status: PlanStatus }) {
  const t = useTranslations("admin.plans.status")
  const { icon: Icon, badge } = STATUS_VIEW[status]
  return (
    <Badge tone={badge}>
      <Icon aria-hidden />
      {t(status)}
    </Badge>
  )
}
