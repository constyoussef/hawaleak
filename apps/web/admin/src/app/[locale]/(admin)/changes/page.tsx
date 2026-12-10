import { PhoneCall } from "lucide-react"
import { getTranslations } from "next-intl/server"
import { EmptyState, PageHeader, Pagination } from "@hawaleak/ui"
import { ChangeLogTable } from "@/components/changes/ChangeLogTable"
import { getReviewQueue } from "@/lib/changes"

const PAGE_SIZE = 25

/** Owner phone/WhatsApp changes waiting for an admin: acknowledge or revert (M1.4). */
export default async function ChangeReviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ page?: string }>
}) {
  const [{ locale }, { page: raw }, t, tc] = await Promise.all([
    params,
    searchParams,
    getTranslations("admin.changes"),
    getTranslations("common"),
  ])
  const page = Math.max(1, Number.parseInt(raw ?? "1", 10) || 1)
  const queue = await getReviewQueue(page, PAGE_SIZE)
  const pageCount = Math.max(1, Math.ceil(queue.total / PAGE_SIZE))

  return (
    <>
      <PageHeader title={t("reviewTitle")} description={t("reviewSubtitle")} />
      {queue.items.length === 0 ? (
        <EmptyState icon={<PhoneCall />} title={t("reviewEmpty")} />
      ) : (
        <div className="space-y-4">
          <ChangeLogTable changes={queue.items} showPlace />
          <Pagination
            page={page}
            pageCount={pageCount}
            hrefFor={(p) => `/${locale}/changes?page=${p}`}
            labels={{
              nav: tc("pagination"),
              previous: tc("previous"),
              next: tc("next"),
              status: (p, count) => tc("pageOf", { page: p, pageCount: count }),
            }}
          />
        </div>
      )}
    </>
  )
}
