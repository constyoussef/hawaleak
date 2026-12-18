import type { ReactNode } from 'react'
import { useLocale } from '@hawaleak/i18n'
import type { PublicPlace } from '@hawaleak/types'
import { CategoryIcon } from '@/components/ui'
import { PlaceRow } from '@/components/worlds/shared/PlaceRow'
import { useWorldTint } from '@/components/worlds/useWorldTint'
import { useCategories } from '@/hooks/useCategories'
import { definitionsFor, placeCategory } from '@/lib/categories'
import { keyAttribute, statusSaysOpen24h } from '@/lib/format'

/** One row of "فاتح دلوقتي": the shared place row with its category on the second line and in its colour. */
export function OpenNowRow({ place, trailing }: { place: PublicPlace; trailing?: ReactNode }) {
  const { locale } = useLocale()
  const category = placeCategory(place)
  const tint = useWorldTint(category)
  const defs = definitionsFor(useCategories(), category.id)
  const extra = [locale === 'en' ? category.nameEn || category.nameAr : category.nameAr, keyAttribute(place, defs, undefined, { skip24h: statusSaysOpen24h(place) })].filter(Boolean).join(' · ')
  return (
    <PlaceRow
      place={place}
      tint={tint}
      extra={extra}
      trailing={trailing}
      leading={<CategoryIcon icon={category.icon} colorKey={category.colorKey} size={36} />}
    />
  )
}
