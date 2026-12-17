"use client"

import { useLocale, useTranslations } from "next-intl"
import { Pencil } from "lucide-react"
import { Badge, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@hawaleak/ui"
import { Link } from "@/i18n/navigation"
import { CategoryBadge } from "../categories/CategoryBadge"
import { floorName } from "@hawaleak/utils"
import type { Entrance, Floor, LinkedPlace } from "@/lib/types/buildings"

const STATUS_TONE: Record<string, "success" | "neutral" | "warning"> = { ACTIVE: "success", DRAFT: "neutral", TEMPORARILY_CLOSED: "warning", INACTIVE: "neutral" }

/** Places linked to the building: where in it they are, their status, and a link to each edit page. */
export function LinkedPlacesSection({ places, floors, entrances }: { places: LinkedPlace[]; floors: Floor[]; entrances: Entrance[] }) {
  const t = useTranslations("buildings.places")
  const tf = useTranslations("buildings.floors")
  const te = useTranslations("buildings.entrances")
  const locale = useLocale()
  if (places.length === 0) return <p className="text-sm text-ink-2">{t("empty")}</p>

  const floorOf = (p: LinkedPlace) => floors.find((f) => f.id === p.floorId)
  const unitOf = (p: LinkedPlace) => floors.flatMap((f) => f.units).find((u) => u.id === p.unitId)
  const entranceOf = (p: LinkedPlace) => entrances.find((e) => e.id === p.entranceId)

  return (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead>{t("name")}</TableHead>
          <TableHead>{t("category")}</TableHead>
          <TableHead>{t("floor")}</TableHead>
          <TableHead>{t("unit")}</TableHead>
          <TableHead>{t("entrance")}</TableHead>
          <TableHead>{t("status")}</TableHead>
          <TableHead className="w-16">
            <span className="sr-only">{t("edit")}</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {places.map((p) => {
          const floor = floorOf(p)
          const unit = unitOf(p)
          const entrance = entranceOf(p)
          return (
            <TableRow key={p.id}>
              <TableCell className="min-w-44">
                <Link href={`/entry/places/${p.id}`} className="font-semibold text-ink hover:text-brand-text hover:underline">
                  {(locale === "ar" && p.nameAr) || p.name}
                </Link>
              </TableCell>
              <TableCell>{p.category ? <CategoryBadge category={p.category} /> : <span className="text-ink-2">—</span>}</TableCell>
              <TableCell className="text-ink-2">{floor ? floorName(floor, locale, (n) => tf("levelName", { level: n })) : "—"}</TableCell>
              <TableCell className="text-ink-2">{unit?.label ?? "—"}</TableCell>
              <TableCell className="text-ink-2">{entrance ? te(`kinds.${entrance.kind}`) : t("mainEntrance")}</TableCell>
              <TableCell>
                <Badge tone={STATUS_TONE[p.branchStatus] ?? "neutral"}>
                  {t(`statuses.${p.branchStatus}` as Parameters<typeof t>[0])}
                </Badge>
              </TableCell>
              <TableCell>
                <Link href={`/entry/places/${p.id}`} aria-label={t("edit")} className="inline-flex size-9 items-center justify-center rounded-sm text-ink-2 hover:bg-surface-2 hover:text-ink">
                  <Pencil aria-hidden className="size-4" />
                </Link>
              </TableCell>
            </TableRow>
          )
        })}
      </TableBody>
    </Table>
  )
}
