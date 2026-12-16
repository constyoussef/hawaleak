import { Building2, Plus, Search } from "lucide-react"
import { getTranslations } from "next-intl/server"
import { Badge, Button, EmptyState, PageHeader, Pagination, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@hawaleak/ui"
import { Link } from "@/i18n/navigation"
import { addressLine } from "@/components/buildings/format"
import { inputClass, selectClass } from "@/components/forms/fieldStyles"
import { getAreas } from "@/lib/areas"
import { getBuildings } from "@/lib/buildings"
import { buildingTitle } from "@/lib/buildings/display"

type Filters = { page?: string; area?: string; q?: string; archived?: string }

/** The staff member's area: nothing stores a last-used one, so the first LIVE area (else the first). */
const ALL = "all"

export default async function BuildingsListPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<Filters>
}) {
  const [{ locale }, filters, areas, t, tCommon] = await Promise.all([params, searchParams, getAreas(), getTranslations("buildings"), getTranslations("common")])
  const defaultArea = (areas.find((a) => a.status === "LIVE") ?? areas[0])?.slug
  const area = filters.area === ALL ? undefined : (filters.area ?? defaultArea)
  const showArchived = filters.archived === "1"
  const q = filters.q?.trim() || ""

  const query = new URLSearchParams({
    page: filters.page || "1",
    pageSize: "15",
    ...(area && { area }),
    ...(q && { q }),
    ...(showArchived && { includeArchived: "true" }),
  })
  const data = await getBuildings(query)

  const hrefFor = (page: number) => {
    const qs = new URLSearchParams({
      area: area ?? ALL,
      ...(q && { q }),
      ...(showArchived && { archived: "1" }),
      page: String(page),
    })
    return `/${locale}/entry/buildings?${qs}`
  }
  const date = new Intl.DateTimeFormat(
    locale === "ar" ? "ar-EG-u-nu-latn-ca-gregory" : "en-GB-u-nu-latn",
    { dateStyle: "medium" },
  )

  return (
    <>
      <PageHeader
        title={t("list.title")}
        description={t("list.total", { total: data.total })}
        actions={
          <Button asChild>
            <Link href="/entry/buildings/new">
              <Plus aria-hidden />
              {t("list.add")}
            </Link>
          </Button>
        }
      />

      {/* One GET form so the area, search and archived toggle combine. */}
      <form role="search" className="mb-4 flex flex-col gap-3 md:flex-row md:items-center">
        <select name="area" defaultValue={area ?? ALL} className={`${selectClass} md:w-52`} aria-label={t("list.areaFilter")}>
          <option value={ALL}>{t("list.allAreas")}</option>
          {areas.map((a) => (
            <option key={a.id} value={a.slug}>
              {locale === "ar" ? a.nameAr : a.nameEn}
            </option>
          ))}
        </select>
        <div className="relative md:w-80">
          <Search aria-hidden className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
          <input type="search" name="q" defaultValue={q} placeholder={t("list.searchPlaceholder")} aria-label={t("list.searchPlaceholder")} className={`${inputClass} ps-10`} />
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-sm text-ink">
          <input type="checkbox" name="archived" value="1" defaultChecked={showArchived} className="size-[18px] cursor-pointer accent-brand" />
          {t("list.showArchived")}
        </label>
        <Button type="submit" variant="secondary">
          {t("list.filter")}
        </Button>
      </form>

      {data.items.length === 0 ? (
        <EmptyState icon={q ? <Search /> : <Building2 />} title={q ? t("list.noMatches") : t("list.empty")} description={q ? t("list.noMatchesHint") : t("list.emptyHint")} />
      ) : (
        <div className="space-y-4">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>{t("list.name")}</TableHead>
                <TableHead>{t("list.address")}</TableHead>
                <TableHead>{t("list.landmark")}</TableHead>
                <TableHead>{t("list.entrances")}</TableHead>
                <TableHead>{t("list.floors")}</TableHead>
                <TableHead>{t("list.places")}</TableHead>
                <TableHead>{t("list.updated")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.items.map((b) => (
                <TableRow key={b.id} className={b.archivedAt ? "opacity-70" : undefined}>
                  <TableCell className="min-w-48">
                    <Link href={`/entry/buildings/${b.id}`} className="font-semibold text-ink hover:text-brand-text hover:underline">
                      {buildingTitle(b, locale, t("unnamed"))}
                    </Link>
                    {b.archivedAt && (
                      <Badge tone="neutral" className="ms-2">
                        {t("list.archivedBadge")}
                      </Badge>
                    )}
                    {b.name && b.nameAr && <span className="block text-[13px] text-ink-2">{locale === "ar" ? b.name : b.nameAr}</span>}
                  </TableCell>
                  <TableCell className="text-ink-2">{addressLine({ ...b, landmark: null, landmarkAr: null }, locale) || "—"}</TableCell>
                  <TableCell className="text-ink-2">{(locale === "ar" ? b.landmarkAr || b.landmark : b.landmark || b.landmarkAr) || "—"}</TableCell>
                  <TableCell className="tabular-nums text-ink-2">{b._count.entrances}</TableCell>
                  <TableCell className="tabular-nums text-ink-2">{b._count.floors}</TableCell>
                  <TableCell className="tabular-nums text-ink-2">{b._count.places}</TableCell>
                  <TableCell className="whitespace-nowrap text-ink-2">{date.format(new Date(b.updatedAt))}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Pagination
            page={data.page}
            pageCount={data.totalPages}
            hrefFor={hrefFor}
            labels={{
              nav: tCommon("pagination"),
              previous: tCommon("previous"),
              next: tCommon("next"),
              status: (page, pageCount) => tCommon("pageOf", { page, pageCount }),
            }}
          />
        </div>
      )}
    </>
  )
}
