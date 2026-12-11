import { notFound } from "next/navigation"
import { getFormatter, getLocale, getTranslations } from "next-intl/server"
import { EmptyState, PageHeader, Pagination, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@hawaleak/ui"
import { cn } from "@hawaleak/utils"
import { PackageOpen } from "lucide-react"
import { Link } from "@/i18n/navigation"
import { CreateTaskForm } from "@/components/delivery/CreateTaskForm"
import { TaskStatusBadge } from "@/components/delivery/parts"
import { selectClass, inputClass } from "@/components/forms/fieldStyles"
import { TASK_STATUS_FILTERS, getRiders, getTasks, ridersEnabled } from "@/lib/delivery"

const PAGE_SIZE = 20

/** Delivery tasks (P7.0.4): filters, list, and the test-task form. Hidden while RIDERS is off. */
export default async function DeliveryPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; riderId?: string; from?: string; to?: string; page?: string }>
}) {
  if (!(await ridersEnabled())) notFound()
  const [q, t, tCommon, format, locale] = await Promise.all([
    searchParams, getTranslations("delivery"), getTranslations("common"), getFormatter(), getLocale(),
  ])
  const status = TASK_STATUS_FILTERS.find((s) => s === q.status) ?? "all"
  const page = Math.max(1, Number(q.page) || 1)
  const day = /^\d{4}-\d{2}-\d{2}$/
  const from = q.from && day.test(q.from) ? q.from : undefined
  const to = q.to && day.test(q.to) ? q.to : undefined
  const riderId = q.riderId?.slice(0, 64) || undefined
  const [list, riders] = await Promise.all([
    getTasks({ status, riderId, from, to, page }, PAGE_SIZE),
    getRiders("all", 1, 100),
  ])
  const pageCount = Math.max(1, Math.ceil(list.total / PAGE_SIZE))
  const params = (over: Record<string, string>) =>
    new URLSearchParams({ ...(status === "all" ? {} : { status }), ...(riderId ? { riderId } : {}), ...(from ? { from } : {}), ...(to ? { to } : {}), ...over })

  return (
    <>
      <PageHeader title={t("title")} description={t("subtitle")} />
      <div className="space-y-6">
        <CreateTaskForm />

        <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t("filter")}>
          {TASK_STATUS_FILTERS.map((s) => (
            <Link
              key={s}
              href={s === "all" ? "/delivery" : `/delivery?status=${s}`}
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
        <form method="get" className="flex flex-wrap items-end gap-3">
          {status !== "all" && <input type="hidden" name="status" value={status} />}
          <label className="space-y-1 text-sm text-ink-2">
            <span>{t("filters.rider")}</span>
            <select name="riderId" defaultValue={riderId ?? ""} className={selectClass}>
              <option value="">{t("filters.anyRider")}</option>
              {riders.items.map((r) => <option key={r.id} value={r.id}>{r.displayName}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-sm text-ink-2">
            <span>{t("filters.from")}</span>
            <input type="date" name="from" defaultValue={from} className={inputClass} />
          </label>
          <label className="space-y-1 text-sm text-ink-2">
            <span>{t("filters.to")}</span>
            <input type="date" name="to" defaultValue={to} className={inputClass} />
          </label>
          <button type="submit" className="h-11 rounded-md border border-separator px-4 text-sm font-medium text-ink hover:bg-surface-2">{t("filters.apply")}</button>
        </form>

        {list.items.length === 0 ? (
          <EmptyState icon={<PackageOpen />} title={t("empty")} />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>{t("table.pickup")}</TableHead>
                <TableHead>{t("table.dropoff")}</TableHead>
                <TableHead>{t("table.status")}</TableHead>
                <TableHead>{t("table.rider")}</TableHead>
                <TableHead>{t("table.created")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.items.map((task) => (
                <TableRow key={task.id}>
                  <TableCell className="font-medium">
                    <Link href={`/delivery/${task.id}`} className="text-brand-text hover:underline">
                      {locale === "ar" && task.pickup.nameAr ? task.pickup.nameAr : task.pickup.name}
                    </Link>
                  </TableCell>
                  <TableCell>{task.dropoff.label}</TableCell>
                  <TableCell><TaskStatusBadge status={task.status} /></TableCell>
                  <TableCell>{task.rider?.displayName ?? "-"}</TableCell>
                  <TableCell className="whitespace-nowrap text-[13px] text-ink-2">{format.dateTime(new Date(task.createdAt), { dateStyle: "medium", timeStyle: "short" })}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        <Pagination
          page={page}
          pageCount={pageCount}
          hrefFor={(p) => `/${locale}/delivery?${params({ page: String(p) })}`}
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
