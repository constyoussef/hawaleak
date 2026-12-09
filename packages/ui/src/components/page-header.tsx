import * as React from "react"
import { cn } from "@hawaleak/utils"

export interface PageHeaderProps {
  title: React.ReactNode
  description?: React.ReactNode
  /** Small line above the title (breadcrumb or section). */
  eyebrow?: React.ReactNode
  /** Primary actions, end-aligned on wide screens. */
  actions?: React.ReactNode
  className?: string
}

function PageHeader({ title, description, eyebrow, actions, className }: PageHeaderProps) {
  return (
    <div className={cn("mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between", className)}>
      <div className="min-w-0">
        {eyebrow ? <div className="mb-1 text-sm font-medium text-ink-2">{eyebrow}</div> : null}
        <h1 className="text-2xl font-bold leading-9 text-ink sm:text-[28px]">{title}</h1>
        {description ? <p className="mt-1 max-w-2xl text-[15px] leading-7 text-ink-2">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  )
}

export { PageHeader }
