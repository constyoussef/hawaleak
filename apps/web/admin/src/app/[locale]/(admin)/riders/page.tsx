import { notFound } from "next/navigation"
import { getTranslations } from "next-intl/server"
import { PageHeader, Pagination } from "@hawaleak/ui"
import { cn } from "@hawaleak/utils"
import { Link } from "@/i18n/navigation"
import { RidersPanel } from "@/components/delivery/RidersPanel"
import { RIDER_STATUS_FILTERS, getRiders, ridersEnabled } from "@/lib/delivery"

const PAGE_SIZE = 20

/** Delivery riders (P7.0.4). Hidden (404) while the API's RIDERS flag is off. */
export default async function RidersPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ status?: string; page?: string }>
}) {
  if (!(await ridersEnabled())) notFound()
  const [{ locale }, q, t, tCommon] = await Promise.all([params, searchParams, getTranslations("riders"), getTranslations("common")])
  const status = RIDER_STATUS_FILTERS.find((s) => s === q.status) ?? "all"
  const page = Math.max(1, Number(q.page) || 1)
  const list = await getRiders(status, page, PAGE_SIZE)
  const pageCount = Math.max(1, Math.ceil(list.total / PAGE_SIZE))

  return (
    <>
      <PageHeader title={t("title")} description={t("subtitle")} />
      <div className="mb-4 flex flex-wrap items-center gap-2" role="group" aria-label={t("filter")}>
        {RIDER_STATUS_FILTERS.map((s) => (
          <Link
            key={s}
            href={s === "all" ? "/riders" : `/riders?status=${s}`}
            aria-current={s === status ? "true" : undefined}
            className={cn(
              "inline-flex h-8 items-center rounded-pill border px-3 text-sm font-medium transition-colors",
              s === status ? "border-brand-text bg-brand-soft text-brand-text" : "border-separator text-ink-2 hover:bg-surface-2 hover:text-ink",
            )}
          >
            {s === "all" ? t("filters.all") : t(`status.${s}`)}
          </Link>
        ))}
      </div>
      <div className="space-y-4">
        <RidersPanel riders={list.items} />
        <Pagination
          page={page}
          pageCount={pageCount}
          hrefFor={(p) => `/${locale}/riders?${new URLSearchParams({ ...(status === "all" ? {} : { status }), page: String(p) })}`}
          labels={{
            nav: tCommon("pagination"),
            previous: tCommon("previous"),
            next: tCommon("next"),
            status: (p, count) => tCommon("pageOf", { page: p, pageCount: count }),
          }}
        />
      </div>
    </>
  )
}
