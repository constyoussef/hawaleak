import * as React from "react"
import { cn } from "@hawaleak/utils"

export interface EmptyStateProps {
  icon?: React.ReactNode
  title: React.ReactNode
  description?: React.ReactNode
  /** One clear next step, e.g. a Button. */
  action?: React.ReactNode
  className?: string
}

function EmptyState({ icon, title, description, action, className }: EmptyStateProps) {
  return (
    <div className={cn("flex flex-col items-center justify-center rounded-lg border border-dashed border-separator px-6 py-14 text-center", className)}>
      {icon ? <div className="mb-4 inline-flex size-12 items-center justify-center rounded-md bg-surface-2 text-ink-2 [&_svg]:size-6">{icon}</div> : null}
      <h3 className="text-lg font-bold text-ink">{title}</h3>
      {description ? <p className="mt-1.5 max-w-sm text-[15px] leading-7 text-ink-2">{description}</p> : null}
      {action ? <div className="mt-6">{action}</div> : null}
    </div>
  )
}

export { EmptyState }
