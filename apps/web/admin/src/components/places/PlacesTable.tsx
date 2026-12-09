import { Pencil } from "lucide-react"
import { useFormatter, useTranslations } from "next-intl"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@hawaleak/ui"
import { Link } from "@/i18n/navigation"
import type { PlaceListItem } from "@/lib/types/places"
import { PlaceStatusBadge } from "./PlaceStatusBadge"
import { CategoryBadge } from "../categories/CategoryBadge"

interface PlacesTableProps {
  places: PlaceListItem[]
  /** "actions" shows an edit button, "date" shows the created date. */
  lastColumn: "actions" | "date"
  className?: string
}

export function PlacesTable({ places, lastColumn, className }: PlacesTableProps) {
  const t = useTranslations("entry.table")
  const format = useFormatter()

  return (
    <Table className={className}>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead>{t("name")}</TableHead>
          <TableHead>{t("type")}</TableHead>
          <TableHead>{t("district")}</TableHead>
          <TableHead>{t("phone")}</TableHead>
          <TableHead>{t("status")}</TableHead>
          <TableHead className={lastColumn === "actions" ? "w-16" : undefined}>
            {lastColumn === "actions" ? <span className="sr-only">{t("actions")}</span> : t("added")}
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {places.map((place) => (
          <TableRow key={place.id}>
            <TableCell className="min-w-48">
              <Link href={`/entry/places/${place.id}`} className="font-semibold text-ink hover:text-brand-text hover:underline">
                {place.name}
              </Link>
              {place.nameAr && <span className="block text-[13px] text-ink-2">{place.nameAr}</span>}
            </TableCell>
            <TableCell>
              <CategoryBadge category={place.category} />
            </TableCell>
            <TableCell className="text-ink-2">{place.district || "—"}</TableCell>
            <TableCell className="whitespace-nowrap text-ink-2">
              <span dir="ltr">{place.phone || "—"}</span>
            </TableCell>
            <TableCell>
              <PlaceStatusBadge status={place.entryStatus} />
            </TableCell>
            <TableCell>
              {lastColumn === "actions" ? (
                <Link
                  href={`/entry/places/${place.id}`}
                  className="inline-flex size-9 items-center justify-center rounded-sm text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
                  title={t("edit")}
                  aria-label={`${t("edit")}: ${place.name}`}
                >
                  <Pencil className="size-4" aria-hidden />
                </Link>
              ) : (
                <span className="whitespace-nowrap text-[13px] text-ink-2">
                  {format.dateTime(new Date(place.createdAt), { dateStyle: "medium" })}
                </span>
              )}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
