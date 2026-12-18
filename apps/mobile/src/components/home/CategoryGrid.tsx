import { StyleSheet, useWindowDimensions, View } from 'react-native'
import type { LocaleCode } from '@hawaleak/i18n'
import type { Category } from '@hawaleak/types'
import { CategoryIcon, Text } from '@/components/ui'
import { AnimatedPressable, useAnimatedPress } from '@/components/ui/usePress'
import { PulseMotif } from '@/components/worlds/motifs'
import { worldFor } from '@/components/worlds/registry'
import type { TileMotifProps } from '@/components/worlds/world'
import { homeCatalogue, homeStrings, useHomeStrings } from '@/i18n/home'
import { doctorsCount, placesCount } from '@/lib/plurals'
import { radius, space, useThemedStyles, type Theme } from '@/theme'
import type { ComponentType } from 'react'

export const DOCTORS = 'doctors'

/** Below this width the grid has 3 columns, from it 4. */
export const GRID_WIDE = 360

/** What an empty category says under its name (never an area name: that read as "nearby"). */
export const SOON = homeStrings.grid.soon

/** One tile of the grid: a category's world, or the doctors tile. */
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

/**
 * Every category as one compact grid: 4 equal columns (3 on narrow screens),
 * each the category's icon on its tint with the plural name underneath.
 * Categories with no places yet stay, muted, and still open their world.
 * Counts are spoken (accessibilityLabel), not shown.
 */
export function CategoryGrid({ items }: { items: GridItem[] }) {
  const styles = useThemedStyles(makeStyles)
  const { width } = useWindowDimensions()
  const columns = width >= GRID_WIDE ? 4 : 3
  const basis = `${100 / columns}%` as const
  return (
    <View style={styles.grid} testID="home-category-grid">
      {items.map((item) => (
        <Cell key={item.key} item={item} basis={basis} />
      ))}
    </View>
  )
}

function Cell({ item, basis }: { item: GridItem; basis: `${number}%` }) {
  const styles = useThemedStyles(makeStyles)
  const s = useHomeStrings()
  const { handlers, animatedStyle } = useAnimatedPress()
  const muted = item.count === 0 && !item.unknown
  return (
    <View style={{ width: basis }}>
      <AnimatedPressable
        accessibilityRole="button"
        accessibilityLabel={[item.label, item.caption].filter(Boolean).join(s.grid.commaSeparator)}
        onPress={item.onPress}
        {...handlers}
        style={[styles.cell, animatedStyle]}
      >
        <View style={muted ? styles.mutedIcon : undefined}>
          <CategoryIcon icon={item.icon} colorKey={item.colorKey} size={48} />
        </View>
        <Text variant="caption" color={muted ? 'ink3' : 'ink'} numberOfLines={2} style={styles.label}>
          {item.label}
        </Text>
      </AnimatedPressable>
    </View>
  )
}

const makeStyles = (_t: Theme) =>
  StyleSheet.create({
    grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: space.sm },
    cell: {
      minHeight: 76,
      alignItems: 'center',
      gap: space.xs,
      paddingHorizontal: space.xs,
      paddingVertical: space.xs,
      borderRadius: radius.lg,
    },
    mutedIcon: { opacity: 0.5 },
    label: { textAlign: 'center' },
  })
