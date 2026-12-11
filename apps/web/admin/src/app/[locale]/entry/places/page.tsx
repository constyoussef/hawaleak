import { MapPin, Plus, Search } from "lucide-react"
import { getTranslations } from "next-intl/server"
import { EntryStatus, UserRole } from "@hawaleak/types"
import { Button, EmptyState, PageHeader, Pagination } from "@hawaleak/ui"
import { auth } from "@/auth"
import { Link } from "@/i18n/navigation"
import { PlacesTable } from "@/components/places/PlacesTable"
import { inputClass, selectClass } from "@/components/forms/fieldStyles"
import { apiFetch } from "@/lib/api"
import type { PlacesPage } from "@/lib/types/places"
import { findCategory, getCategories } from "@/lib/categories"

// `type` is the pre-M1.2 filter (bookmarks); it maps to its category.
type Filters = { page?: string; category?: string; type?: string; status?: string; search?: string }

export default async function PlacesListPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<Filters>
}) {
  const [{ locale }, filters, categories, session] = await Promise.all([params, searchParams, getCategories(), auth()])
  const isAdmin = session?.user.role === UserRole.ADMIN
  const t = await getTranslations("entry.places")
  const category = findCategory(categories, filters)?.slug
  const tStatus = await getTranslations("status")
  const tCommon = await getTranslations("common")

  const query = new URLSearchParams({
    page: filters.page || "1",
    pageSize: "15",
    ...(category && { category }),
    ...(filters.status && { status: filters.status }),
    ...(filters.search && { search: filters.search }),
  })
  const data = await apiFetch<PlacesPage>(`/places?${query}`)
  const filtered = Boolean(category || filters.status || filters.search)

  const hrefFor = (page: number) => {
    const qs = new URLSearchParams({
      ...(category && { category }),
      ...(filters.status && { status: filters.status }),
      ...(filters.search && { search: filters.search }),
      page: String(page),
    })
    return `/${locale}/entry/places?${qs}`
  }

  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("total", { total: data.total })}
        actions={
          <Button asChild>
            <Link href="/entry/places/new">
              <Plus aria-hidden />
              {t("add")}
            </Link>
          </Button>
        }
      />

      {/* One GET form so search, type and status filters combine. */}
      <form role="search" className="mb-4 flex flex-col gap-3 md:flex-row md:items-center">
        <div className="relative md:w-80">
          <Search aria-hidden className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
          <input
            type="search"
            name="search"
            defaultValue={filters.search || ""}
            placeholder={t("searchPlaceholder")}
            aria-label={t("searchPlaceholder")}
            className={`${inputClass} ps-10`}
          />
        </div>
        <select name="category" defaultValue={category || ""} className={`${selectClass} md:w-44`} aria-label={t("typeFilter")}>
          <option value="">{t("allTypes")}</option>
          {categories.map((c) => (
            <option key={c.id} value={c.slug}>
              {locale === "ar" ? c.nameAr : c.nameEn}
            </option>
          ))}
        </select>
        <select name="status" defaultValue={filters.status || ""} className={`${selectClass} md:w-44`} aria-label={t("statusFilter")}>
          <option value="">{t("allStatuses")}</option>
          {Object.values(EntryStatus).map((status) => (
            <option key={status} value={status}>
              {tStatus(status)}
            </option>
          ))}
        </select>
        <div className="flex gap-2">
          <Button type="submit" variant="secondary">
            {t("filter")}
          </Button>
          {filtered && (
            <Button asChild variant="plain">
              <Link href="/entry/places">{t("clear")}</Link>
            </Button>
          )}
        </div>
      </form>

      {data.items.length === 0 ? (
        <EmptyState
          icon={filtered ? <Search /> : <MapPin />}
          title={filtered ? t("noMatches") : t("empty")}
          description={filtered ? t("noMatchesHint") : undefined}
        />
      ) : (
        <div className="space-y-4">
          <PlacesTable places={data.items} lastColumn="actions" canDelete={isAdmin} />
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
