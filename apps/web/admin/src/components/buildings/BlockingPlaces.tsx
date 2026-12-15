"use client"

import { useLocale, useTranslations } from "next-intl"
import { Link } from "@/i18n/navigation"
import type { LinkedPlace } from "@/lib/types/buildings"

/** The places that stop a delete or an archive (409), each linked to its edit page. */
export function BlockingPlaces({ places }: { places: Pick<LinkedPlace, "id" | "name" | "nameAr">[] }) {
  const t = useTranslations("buildings")
  const locale = useLocale()
  if (places.length === 0) return null
  return (
    <ul className="mt-2 list-disc space-y-1 ps-5 text-sm">
      {places.map((p) => (
        <li key={p.id}>
          <Link href={`/entry/places/${p.id}`} className="font-medium underline">
            {(locale === "ar" && p.nameAr) || p.name}
          </Link>
        </li>
      ))}
    </ul>
  )
}
