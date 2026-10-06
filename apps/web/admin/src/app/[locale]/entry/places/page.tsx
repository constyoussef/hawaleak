import { Plus, Search } from "lucide-react"
import { getTranslations } from "next-intl/server"
import { EntryStatus, PlaceType } from "@hawaleak/types"
import { Link } from "@/i18n/navigation"
import { PlacesTable } from "@/components/places/PlacesTable"
import { apiFetch } from "@/lib/api"
import type { PlacesPage } from "@/lib/types/places"

type Filters = { page?: string; type?: string; status?: string; search?: string }

const selectClass =
  "px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring"

export default async function PlacesListPage({
  searchParams,
}: {
  searchParams: Promise<Filters>
}) {
  const filters = await searchParams
  const t = await getTranslations("entry.places")
  const tTypes = await getTranslations("placeTypes")
  const tStatus = await getTranslations("status")

  const query = new URLSearchParams({
    page: filters.page || "1",
    pageSize: "15",
    ...(filters.type && { type: filters.type }),
    ...(filters.status && { status: filters.status }),
    ...(filters.search && { search: filters.search }),
  })
  const data = await apiFetch<PlacesPage>(`/places?${query}`)

  const pageHref = (page: number) => ({
    pathname: "/entry/places",
    query: { ...filters, page: String(page) },
  })

  return (
    <div className="space-y-6">
      {/* One GET form so search, type and status filters combine. */}
      <form className="rounded-xl border border-border bg-card p-4 shadow-sm flex flex-col md:flex-row items-center gap-3">
        <div className="w-full md:w-80 relative flex items-center">
          <input
            type="search"
            name="search"
            defaultValue={filters.search || ""}
            placeholder={t("searchPlaceholder")}
            className="w-full ps-9 pe-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
          <Search size={16} className="absolute start-3 text-muted-foreground pointer-events-none" />
        </div>

        <select name="type" defaultValue={filters.type || ""} className={selectClass} aria-label={t("typeFilter")}>
          <option value="">{t("allTypes")}</option>
          {Object.values(PlaceType).map((type) => (
            <option key={type} value={type}>
              {tTypes(type)}
            </option>
          ))}
        </select>

        <select name="status" defaultValue={filters.status || ""} className={selectClass} aria-label={t("statusFilter")}>
          <option value="">{t("allStatuses")}</option>
          {Object.values(EntryStatus).map((status) => (
            <option key={status} value={status}>
              {tStatus(status)}
            </option>
          ))}
        </select>

        <button type="submit" className="px-3 py-2 rounded-lg bg-accent text-accent-foreground text-xs font-medium">
          {t("filter")}
        </button>

        <Link
          href="/entry/places/new"
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition-opacity shadow-sm md:ms-auto"
        >
          <Plus size={16} />
          <span>{t("add")}</span>
        </Link>
      </form>

      <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
        {data.items.length === 0 ? (
          <div className="p-12 text-center text-muted-foreground">
            <p className="text-sm">{t("empty")}</p>
          </div>
        ) : (
          <PlacesTable places={data.items} lastColumn="actions" />
        )}

        {data.totalPages > 1 && (
          <div className="p-4 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
            <span>{t("pageInfo", { page: data.page, totalPages: data.totalPages, total: data.total })}</span>
            <div className="flex items-center gap-2">
              {data.page > 1 && (
                <Link href={pageHref(data.page - 1)} className="px-3 py-1.5 rounded-md border border-border bg-background hover:bg-accent">
                  {t("prev")}
                </Link>
              )}
              {data.page < data.totalPages && (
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
