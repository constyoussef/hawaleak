import { Edit, Clock, Hourglass, MapPin, PhoneOff } from "lucide-react"
import { getFormatter, getTranslations } from "next-intl/server"
import { Link } from "@/i18n/navigation"
import { PlaceTypeBadge } from "@/components/places/PlaceTypeBadge"
import { VerifyButton } from "@/components/places/VerifyButton"
import { StatCard } from "@/components/ui/StatCard"
import { apiFetch } from "@/lib/api"
import type { QaIssue, QaListResponse, QaSummary } from "@/lib/types/places"

const PAGE_SIZE = 15

const ISSUES: { key: QaIssue; icon: typeof Clock; tone: string; toneBg: string }[] = [
  { key: "missingHours", icon: Clock, tone: "text-amber-500", toneBg: "bg-amber-500/10" },
  { key: "missingPhone", icon: PhoneOff, tone: "text-rose-500", toneBg: "bg-rose-500/10" },
  { key: "unverified", icon: Hourglass, tone: "text-sky-500", toneBg: "bg-sky-500/10" },
  { key: "stale", icon: Clock, tone: "text-violet-500", toneBg: "bg-violet-500/10" },
]

function parseIssue(value?: string): QaIssue {
  return ISSUES.find((i) => i.key === value)?.key ?? "missingHours"
}

export default async function QaPage({
  searchParams,
}: {
  searchParams: Promise<{ issue?: string; page?: string }>
}) {
  const params = await searchParams
  const issue = parseIssue(params.issue)
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1)

  const t = await getTranslations("entry.qa")
  const tTable = await getTranslations("entry.table")
  const format = await getFormatter()

  const query = new URLSearchParams({ issue, page: String(page), pageSize: String(PAGE_SIZE) })
  const [summary, data] = await Promise.all([
    apiFetch<QaSummary>("/places/qa/summary"),
    apiFetch<QaListResponse>(`/places/qa?${query}`),
  ])

  const totalPages = Math.max(1, Math.ceil(data.total / data.pageSize))
  const pageHref = (p: number) => ({ pathname: "/entry/qa", query: { issue, page: String(p) } })

  return (
    <div className="space-y-6">
      <div>
        <h3 className="font-bold text-lg text-foreground">{t("title")}</h3>
        <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {ISSUES.map(({ key, icon, tone, toneBg }) => (
          <Link
            key={key}
            href={{ pathname: "/entry/qa", query: { issue: key } }}
            aria-current={key === issue ? "true" : undefined}
            className={`block rounded-xl transition-shadow hover:shadow-md ${
              key === issue ? "ring-2 ring-primary" : ""
            }`}
          >
            <StatCard label={t(`issues.${key}.label`)} value={summary[key]} icon={icon} tone={tone} toneBg={toneBg} />
          </Link>
        ))}
      </div>

      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <MapPin size={14} />
        <span>{t("total", { total: summary.total })}</span>
      </p>

      <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
        <div className="p-5 border-b border-border">
          <h3 className="font-bold text-base text-foreground">{t(`issues.${issue}.label`)}</h3>
          <p className="text-xs text-muted-foreground">{t("listCount", { count: data.total })}</p>
        </div>

        {data.items.length === 0 ? (
          <div className="p-12 text-center text-muted-foreground">
            <p className="text-sm">{t(`issues.${issue}.empty`)}</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-start text-sm">
              <thead className="bg-muted/50 text-muted-foreground border-b border-border">
                <tr>
                  <th className="p-3.5 font-medium text-start">{tTable("name")}</th>
                  <th className="p-3.5 font-medium text-start">{tTable("type")}</th>
                  <th className="p-3.5 font-medium text-start">{tTable("district")}</th>
                  <th className="p-3.5 font-medium text-start">{tTable("phone")}</th>
                  <th className="p-3.5 font-medium text-start">{t("updated")}</th>
                  <th className="p-3.5 font-medium text-start">{tTable("actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.items.map((place) => (
                  <tr key={place.id} className="hover:bg-muted/30 transition-colors">
                    <td className="p-3.5">
                      <span className="font-semibold text-foreground">{place.name}</span>
                      {place.nameAr && (
                        <span className="block text-xs text-muted-foreground">{place.nameAr}</span>
                      )}
                    </td>
                    <td className="p-3.5">
                      <PlaceTypeBadge type={place.type} />
                    </td>
                    <td className="p-3.5 text-muted-foreground">{place.district || "—"}</td>
                    <td className="p-3.5 text-muted-foreground" dir="ltr">
                      {place.phone || "—"}
                    </td>
                    <td className="p-3.5 text-xs text-muted-foreground">
                      {format.dateTime(new Date(place.updatedAt), { dateStyle: "medium" })}
                    </td>
                    <td className="p-3.5">
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/entry/places/${place.id}`}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-border bg-background hover:bg-accent text-xs font-medium"
                        >
                          <Edit size={14} />
                          <span>{tTable("edit")}</span>
                        </Link>
                        {issue === "unverified" && <VerifyButton id={place.id} />}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {totalPages > 1 && (
          <div className="p-4 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
            <span>{t("pageInfo", { page: data.page, totalPages, total: data.total })}</span>
            <div className="flex items-center gap-2">
              {data.page > 1 && (
                <Link href={pageHref(data.page - 1)} className="px-3 py-1.5 rounded-md border border-border bg-background hover:bg-accent">
                  {t("prev")}
                </Link>
              )}
              {data.page < totalPages && (
                <Link href={pageHref(data.page + 1)} className="px-3 py-1.5 rounded-md border border-border bg-background hover:bg-accent">
                  {t("next")}
                </Link>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
