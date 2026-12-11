import { getTranslations } from "next-intl/server"
import type { ClaimReviewKind } from "@hawaleak/types"
import { PageHeader } from "@hawaleak/ui"
import { cn } from "@hawaleak/utils"
import { Link } from "@/i18n/navigation"
import { ReviewsTable } from "@/components/reviews/ReviewsTable"
import { REVIEW_STATUS_FILTERS, getReviewCounts, getReviewList, type ReviewStatusFilter } from "@/lib/reviews"

/** Claims and owner-created drafts waiting for an officer (P2.7). */
export default async function ReviewsPage({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string; status?: string }>
}) {
  const [{ kind: rawKind, status: rawStatus }, t] = await Promise.all([searchParams, getTranslations("reviews")])
  const kind: ClaimReviewKind = rawKind === "draft" ? "draft" : "claim"
  const status = REVIEW_STATUS_FILTERS.find((s) => s === rawStatus) ?? "open"
  const [list, counts] = await Promise.all([getReviewList(kind, status), getReviewCounts()])

  const href = (k: ClaimReviewKind, s: ReviewStatusFilter) => `/reviews?kind=${k}${s === "open" ? "" : `&status=${s}`}`
  const tabs: { kind: ClaimReviewKind; label: string; count: number | null }[] = [
    { kind: "claim", label: t("tabClaims"), count: counts?.claims ?? null },
    { kind: "draft", label: t("tabDrafts"), count: counts?.drafts ?? null },
  ]

  return (
    <>
      <PageHeader title={t("title")} description={t("subtitle")} />
      <nav aria-label={t("tabs")} className="mb-4 flex items-center gap-1 overflow-x-auto border-b border-separator">
        {tabs.map((tab) => (
          <Link
            key={tab.kind}
            href={href(tab.kind, status)}
            aria-current={tab.kind === kind ? "page" : undefined}
            className={cn(
              "-mb-px inline-flex h-11 shrink-0 items-center gap-2 border-b-2 px-3 text-[15px] font-medium transition-colors",
              tab.kind === kind ? "border-brand text-ink" : "border-transparent text-ink-2 hover:text-ink",
            )}
          >
            {tab.label}
            {tab.count !== null && (
              <span className="rounded-pill bg-surface-2 px-2 text-xs font-semibold tabular-nums text-ink-2">{tab.count}</span>
            )}
          </Link>
        ))}
      </nav>
      <div className="mb-4 flex flex-wrap items-center gap-2" role="group" aria-label={t("filter")}>
        {REVIEW_STATUS_FILTERS.map((s) => (
          <Link
            key={s}
            href={href(kind, s)}
            aria-current={s === status ? "true" : undefined}
            className={cn(
              "inline-flex h-8 items-center rounded-pill border px-3 text-sm font-medium transition-colors",
              s === status ? "border-brand-text bg-brand-soft text-brand-text" : "border-separator text-ink-2 hover:bg-surface-2 hover:text-ink",
            )}
          >
            {t(`filters.${s}`)}
          </Link>
        ))}
      </div>
      {/* key: switching tab or filter starts a fresh list */}
      <ReviewsTable key={`${kind}:${status}`} kind={kind} status={status} initialRows={list.data} initialCursor={list.nextCursor} />
    </>
  )
}
