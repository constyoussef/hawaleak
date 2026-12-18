import type { LocaleCode } from '@hawaleak/i18n'
import type { Category } from '@hawaleak/types'
import { PulseMotif } from '@/components/worlds/motifs'
import { worldFor } from '@/components/worlds/registry'
import type { TileMotifProps } from '@/components/worlds/world'
import { homeCatalogue, homeStrings } from '@/i18n/home'
import { doctorsCount, placesCount } from '@/lib/plurals'
import type { ComponentType } from 'react'

export const DOCTORS = 'doctors'

/** What an empty category says under its name (never an area name: that read as "nearby"). */
export const SOON = homeStrings.grid.soon

/** One category chip (or the doctors chip): a category's world, or the doctors tile. */
export interface GridItem {
  key: string
  label: string
  icon: string
  colorKey: string
  /** Real places here (doctors for the doctors tile). */
  count: number
  /** What sits under the name: the count, or SOON when there are none yet. */
  caption: string
  /** Count not known yet (loading or failed): the tile shows no caption and is not "coming". */
  unknown?: boolean
  Motif: ComponentType<TileMotifProps>
  onPress: () => void
}

/**
 * Builds the tiles: every active category in admin order (the doctors tile
 * right after the first category that has doctors), with the real count of
 * places in the area under each name. A category with none stays, quietly,
 * and says it is coming to the area.
 */
export function buildGridItems({
  categories,
  counts,
  doctorsTotal,
  locale = 'ar',
  onCategory,
  onDoctors,
}: {
  categories: Category[]
  counts: Record<string, number>
  doctorsTotal: number | undefined
  locale?: LocaleCode
  onCategory: (c: Category) => void
  onDoctors: (() => void) | undefined
}): GridItem[] {
  const strings = homeCatalogue.bind(locale)
  const soon = strings.grid.soon
  const firstDoctors = onDoctors ? categories.find((c) => c.supportsDoctors)?.id : undefined
  return [...categories]
    .sort((a, b) => a.sort - b.sort)
    .flatMap((c): GridItem[] => {
      const n = counts[c.slug] ?? 0
      const main: GridItem = {
        key: c.slug,
        label: locale === 'en' ? c.pluralEn || c.pluralAr : c.pluralAr,
        icon: c.icon,
        colorKey: c.colorKey,
        count: n,
        caption: n > 0 ? placesCount(n) : soon,
        Motif: worldFor(c).tile,
        onPress: () => onCategory(c),
      }
      if (!onDoctors || c.id !== firstDoctors) return [main]
      return [
        main,
        {
          key: DOCTORS,
          label: strings.grid.doctors,
          icon: 'people',
          colorKey: c.colorKey,
          count: doctorsTotal ?? 0,
          unknown: doctorsTotal === undefined,
          caption: doctorsTotal === undefined ? '' : doctorsTotal > 0 ? doctorsCount(doctorsTotal) : soon,
          Motif: PulseMotif,
          onPress: onDoctors,
        },
      ]
    })
}
