import { CheckCircle2, CircleDashed, GitPullRequest, Loader, PauseCircle, type LucideIcon } from "lucide-react"
import type { BadgeProps } from "@hawaleak/ui"
import type { StatTone } from "@/components/ui/StatCard"
import type { PlanStatus } from "@/lib/plans/plans-status"

/**
 * One place for how each status looks. Colours are the design tokens, so they
 * follow the light/dark theme; every status also has its own icon and a text
 * label, so colour is never the only signal.
 */
export const STATUS_VIEW: Record<
  PlanStatus,
  { icon: LucideIcon; badge: NonNullable<BadgeProps["tone"]>; tile: StatTone; bg: string; stroke: string }
> = {
  done: { icon: CheckCircle2, badge: "success", tile: "success", bg: "bg-open", stroke: "stroke-open" },
  in_review: { icon: GitPullRequest, badge: "info", tile: "info", bg: "bg-info", stroke: "stroke-info" },
  in_progress: { icon: Loader, badge: "warning", tile: "warning", bg: "bg-closing-soon", stroke: "stroke-closing-soon" },
  held: { icon: PauseCircle, badge: "danger", tile: "danger", bg: "bg-danger", stroke: "stroke-danger" },
  not_started: { icon: CircleDashed, badge: "neutral", tile: "neutral", bg: "bg-ink-3", stroke: "stroke-ink-3" },
}
