import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@hawaleak/utils"

const badgeVariants = cva("inline-flex items-center gap-1.5 whitespace-nowrap rounded-pill px-2.5 py-0.5 text-xs font-semibold [&_svg]:size-3.5", {
  variants: {
    tone: {
      neutral: "bg-surface-2 text-ink-2",
      brand: "bg-brand-soft text-brand-text",
      success: "bg-open-soft text-open",
      warning: "bg-closing-soon-soft text-closing-soon",
      danger: "bg-danger-soft text-danger",
      info: "bg-info-soft text-info",
      outline: "border border-separator text-ink-2",
    },
  },
  defaultVariants: { tone: "neutral" },
})

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

function Badge({ className, tone, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />
}

export type OpenTone = "open" | "closingSoon" | "closed"

const PILL: Record<OpenTone, string> = {
  open: "bg-open-soft text-open",
  closingSoon: "bg-closing-soon-soft text-closing-soon",
  closed: "bg-surface-2 text-closed",
}

/** Same signal as the app: a dot (hollow when closed) plus "until when". */
function StatusPill({ tone, className, children }: { tone: OpenTone; className?: string; children: React.ReactNode }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-pill px-2.5 py-1 text-xs font-medium", PILL[tone], className)}>
      <span aria-hidden className={cn("size-2 rounded-full", tone === "closed" ? "border-[1.5px] border-current" : "bg-current")} />
      {children}
    </span>
  )
}

export { Badge, badgeVariants, StatusPill }
