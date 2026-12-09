import { Clock, Hourglass, Pencil, PhoneOff, ShieldCheck, CalendarClock } from "lucide-react"
import { getFormatter, getTranslations } from "next-intl/server"
import {
  Button,
  EmptyState,
  PageHeader,
  Pagination,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@hawaleak/ui"
import { Link } from "@/i18n/navigation"
import { CategoryBadge } from "@/components/categories/CategoryBadge"
import { VerifyButton } from "@/components/places/VerifyButton"
import { StatCard, type StatTone } from "@/components/ui/StatCard"
import { apiFetch } from "@/lib/api"
import type { QaIssue, QaListResponse, QaSummary } from "@/lib/types/places"

const PAGE_SIZE = 15

const ISSUES: { key: QaIssue; icon: typeof Clock; tone: StatTone }[] = [
  { key: "missingHours", icon: Clock, tone: "warning" },
  { key: "missingPhone", icon: PhoneOff, tone: "danger" },
  { key: "unverified", icon: Hourglass, tone: "info" },
  { key: "stale", icon: CalendarClock, tone: "neutral" },
]

function parseIssue(value?: string): QaIssue {
  return ISSUES.find((i) => i.key === value)?.key ?? "missingHours"
}

export default async function QaPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ issue?: string; page?: string }>
}) {
  const [{ locale }, query] = await Promise.all([params, searchParams])
  const issue = parseIssue(query.issue)
  const page = Math.max(1, Number.parseInt(query.page ?? "1", 10) || 1)

  const [t, tTable, tCommon, format] = await Promise.all([
    getTranslations("entry.qa"),
    getTranslations("entry.table"),
    getTranslations("common"),
    getFormatter(),
  ])

  const qs = new URLSearchParams({ issue, page: String(page), pageSize: String(PAGE_SIZE) })
  const [summary, data] = await Promise.all([
    apiFetch<QaSummary>("/places/qa/summary"),
    apiFetch<QaListResponse>(`/places/qa?${qs}`),
  ])

  const totalPages = Math.max(1, Math.ceil(data.total / data.pageSize))

  return (
    <>
      <PageHeader title={t("title")} description={t("subtitle")} />

      <nav aria-label={t("issuesNav")} className="mb-8">
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {ISSUES.map(({ key, icon, tone }) => (
            <li key={key}>
              <Link
                href={{ pathname: "/entry/qa", query: { issue: key } }}
                aria-current={key === issue ? "page" : undefined}
                className="block h-full rounded-lg transition-shadow hover:shadow-raised"
              >
                <StatCard label={t(`issues.${key}.label`)} value={summary[key]} icon={icon} tone={tone} selected={key === issue} />
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <section aria-labelledby="qa-list-title" className="space-y-4">
        <div>
          <h2 id="qa-list-title" className="text-lg font-bold text-ink">{t(`issues.${issue}.label`)}</h2>
          <p className="text-sm text-ink-2">
            {t("listCount", { count: data.total })} · {t("total", { total: summary.total })}
          </p>
        </div>

        {data.items.length === 0 ? (
          <EmptyState icon={<ShieldCheck />} title={t(`issues.${issue}.empty`)} />
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>{tTable("name")}</TableHead>
                  <TableHead>{tTable("type")}</TableHead>
                  <TableHead>{tTable("district")}</TableHead>
                  <TableHead>{tTable("phone")}</TableHead>
                  <TableHead>{t("updated")}</TableHead>
                  <TableHead>
                    <span className="sr-only">{tTable("actions")}</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.items.map((place) => (
                  <TableRow key={place.id}>
                    <TableCell className="min-w-48">
                      <span className="font-semibold text-ink">{place.name}</span>
                      {place.nameAr && <span className="block text-[13px] text-ink-2">{place.nameAr}</span>}
                    </TableCell>
                    <TableCell>
                      <CategoryBadge category={place.category} />
                    </TableCell>
                    <TableCell className="text-ink-2">{place.district || "—"}</TableCell>
                    <TableCell className="whitespace-nowrap text-ink-2">
                      <span dir="ltr">{place.phone || "—"}</span>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-[13px] text-ink-2">
                      {format.dateTime(new Date(place.updatedAt), { dateStyle: "medium" })}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center justify-end gap-2">
                        {issue === "unverified" && <VerifyButton id={place.id} name={place.name} />}
                        <Button asChild variant="plain" size="sm">
                          <Link href={`/entry/places/${place.id}`} aria-label={`${tTable("edit")}: ${place.name}`}>
                            <Pencil aria-hidden />
                            {tTable("edit")}
                          </Link>
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Pagination
              page={data.page}
              pageCount={totalPages}
              hrefFor={(p) => `/${locale}/entry/qa?${new URLSearchParams({ issue, page: String(p) })}`}
              labels={{
                nav: tCommon("pagination"),
                previous: tCommon("previous"),
                next: tCommon("next"),
                status: (p, count) => tCommon("pageOf", { page: p, pageCount: count }),
              }}
            />
          </>
        )}
      </section>
    </>
  )
}
