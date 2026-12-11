import { getTranslations } from "next-intl/server"
import { PageHeader } from "@hawaleak/ui"
import { cn } from "@hawaleak/utils"
import { Link } from "@/i18n/navigation"
import { TransfersTable } from "@/components/transfers/TransfersTable"
import { TRANSFER_STATUS_FILTERS, getTransferList } from "@/lib/transfers"

/** Ownership transfers (P2.9): open ones by default, oldest first. */
export default async function TransfersPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const [{ status: raw }, t] = await Promise.all([searchParams, getTranslations("transfers")])
  const status = TRANSFER_STATUS_FILTERS.find((s) => s === raw) ?? "open"
  const list = await getTransferList(status)

  return (
    <>
      <PageHeader title={t("title")} description={t("subtitle")} />
      <div className="mb-4 flex flex-wrap items-center gap-2" role="group" aria-label={t("filter")}>
        {TRANSFER_STATUS_FILTERS.map((s) => (
          <Link
            key={s}
            href={s === "open" ? "/transfers" : `/transfers?status=${s}`}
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
      {/* key: switching the filter starts a fresh list */}
      <TransfersTable key={status} status={status} initialRows={list.data} initialCursor={list.nextCursor} />
    </>
  )
}
