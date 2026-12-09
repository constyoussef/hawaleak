import * as React from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { cn } from "@hawaleak/utils"

export interface PaginationLabels {
  nav: string
  previous: string
  next: string
  /** e.g. (3, 12) => "صفحة 3 من 12" */
  status: (page: number, pageCount: number) => string
}

export interface PaginationProps {
  page: number
  pageCount: number
  labels: PaginationLabels
  /** Link-based (server pages): build the URL for a page. */
  hrefFor?: (page: number) => string
  /** Or state-based. */
  onPageChange?: (page: number) => void
  className?: string
}

const ITEM =
  "inline-flex h-10 items-center gap-1.5 rounded-pill border border-separator bg-surface px-4 text-sm font-medium text-ink hover:bg-surface-2 aria-disabled:pointer-events-none aria-disabled:opacity-40"

/** Previous / "page x of y" / next. Arrows follow the reading direction. */
export function Pagination({ page, pageCount, labels, hrefFor, onPageChange, className }: PaginationProps) {
  if (pageCount <= 1) return null
  const prev = Math.max(1, page - 1)
  const next = Math.min(pageCount, page + 1)

  // Server-safe: an onClick is only attached when onPageChange is given.
  const control = (target: number, disabled: boolean, children: React.ReactNode, label: string) => {
    if (onPageChange) {
      return (
        <button type="button" className={ITEM} aria-label={label} aria-disabled={disabled || undefined} disabled={disabled} onClick={() => onPageChange(target)}>
          {children}
        </button>
      )
    }
    if (hrefFor && !disabled) {
      return (
        <a href={hrefFor(target)} className={ITEM} aria-label={label}>
          {children}
        </a>
      )
    }
    return (
      <span className={ITEM} aria-disabled="true">
        {children}
      </span>
    )
  }

  return (
    <nav aria-label={labels.nav} className={cn("flex items-center justify-between gap-3", className)}>
      {control(prev, page <= 1, <><ChevronRight className="size-4 ltr:rotate-180" aria-hidden />{labels.previous}</>, labels.previous)}
      <p className="text-sm text-ink-2" aria-live="polite">
        {labels.status(page, pageCount)}
      </p>
      {control(next, page >= pageCount, <>{labels.next}<ChevronLeft className="size-4 ltr:rotate-180" aria-hidden /></>, labels.next)}
    </nav>
  )
}
