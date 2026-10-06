import { Edit } from "lucide-react"
import { useFormatter, useTranslations } from "next-intl"
import { Link } from "@/i18n/navigation"
import type { PlaceListItem } from "@/lib/types/places"
import { PlaceStatusBadge } from "./PlaceStatusBadge"
import { PlaceTypeBadge } from "./PlaceTypeBadge"

interface PlacesTableProps {
  places: PlaceListItem[]
  /** "actions" shows an edit button, "date" shows the created date. */
  lastColumn: "actions" | "date"
}

export function PlacesTable({ places, lastColumn }: PlacesTableProps) {
  const t = useTranslations("entry.table")
  const format = useFormatter()

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-start text-sm">
        <thead className="bg-muted/50 text-muted-foreground border-b border-border">
          <tr>
            <th className="p-3.5 font-medium text-start">{t("name")}</th>
            <th className="p-3.5 font-medium text-start">{t("type")}</th>
            <th className="p-3.5 font-medium text-start">{t("district")}</th>
            <th className="p-3.5 font-medium text-start">{t("phone")}</th>
            <th className="p-3.5 font-medium text-start">{t("status")}</th>
            <th className="p-3.5 font-medium text-start">
              {lastColumn === "actions" ? t("actions") : t("added")}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {places.map((place) => (
            <tr key={place.id} className="hover:bg-muted/30 transition-colors">
              <td className="p-3.5">
                <Link
                  href={`/entry/places/${place.id}`}
                  className="font-semibold text-foreground hover:text-primary"
                >
                  {place.name}
                </Link>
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
              <td className="p-3.5">
                <PlaceStatusBadge status={place.entryStatus} />
              </td>
              <td className="p-3.5">
                {lastColumn === "actions" ? (
                  <Link
                    href={`/entry/places/${place.id}`}
                    className="inline-flex p-1.5 rounded-md hover:bg-accent text-muted-foreground hover:text-foreground transition-colors"
                    title={t("edit")}
                    aria-label={t("edit")}
                  >
                    <Edit size={16} />
                  </Link>
                ) : (
                  <span className="text-xs text-muted-foreground">
                    {format.dateTime(new Date(place.createdAt), { dateStyle: "medium" })}
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
