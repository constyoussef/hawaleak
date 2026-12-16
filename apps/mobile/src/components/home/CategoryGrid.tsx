import { StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import type { LocaleCode } from '@hawaleak/i18n'
import type { Category } from '@hawaleak/types'
import { isIconName, Text } from '@/components/ui'
import { AnimatedPressable, useAnimatedPress } from '@/components/ui/usePress'
import { PulseMotif } from '@/components/worlds/motifs'
import { worldFor } from '@/components/worlds/registry'
import { useWorldTint } from '@/components/worlds/useWorldTint'
import type { TileMotifProps } from '@/components/worlds/world'
import { homeCatalogue, homeStrings, useHomeStrings } from '@/i18n/home'
import { doctorsCount, placesCount } from '@/lib/plurals'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'
import { layoutRows, type GridRow } from './layout'
import type { ComponentType } from 'react'

export const DOCTORS = 'doctors'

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
 * All the categories as one composed grid. The time-relevant tile leads as a
 * full-width banner (only when it has places). The tiles with places follow
 * in rows of two that alternate 3:2 and 2:3, tall and short, and close with a
 * wide tile when the count is odd. Categories with no places yet are a quiet
 * compact group underneath, each still in its own tint and motif, and tappable.
 */
export function CategoryGrid({
  items,
  lead,
  leadKicker,
  leadIcon,
}: {
  items: GridItem[]
  /** Key of the tile that leads. */
  lead?: string
  leadKicker: string
  leadIcon: 'sunny' | 'moon' | 'flash'
}) {
  const styles = useThemedStyles(makeStyles)
  const s = useHomeStrings()
  const leadItem = items.find((i) => i.key === lead)
  const active = items.filter((i) => i !== leadItem && (i.count > 0 || i.unknown))
  const coming = items.filter((i) => i.count === 0 && !i.unknown)
  const rows = layoutRows(active)
  return (
    <View style={styles.grid}>
      {leadItem ? <LeadTile item={leadItem} kicker={leadKicker} icon={leadIcon} /> : null}
      {rows.map((row, r) => (
        <Row key={r} row={row} />
      ))}
      {coming.length > 0 ? (
        <View style={styles.coming}>
          <Text variant="label" color="ink2" accessibilityRole="header">
            {s.grid.comingSoonHeader}
          </Text>
          <View style={styles.comingGrid}>
            {coming.map((item) => (
              <ComingTile key={item.key} item={item} />
            ))}
          </View>
        </View>
      ) : null}
    </View>
  )
}

function Row({ row }: { row: GridRow<GridItem> }) {
  const styles = useThemedStyles(makeStyles)
  return (
    <View style={styles.row}>
      {row.items.map((item, i) => (
        <Tile key={item.key} item={item} weight={row.weights[i]} tall={row.tall} wide={row.wide} />
      ))}
    </View>
  )
}

function Glyph({ name, size, color }: { name: string; size: number; color: string }) {
  return <Ionicons name={isIconName(name) ? name : 'ellipse-outline'} size={size} color={color} />
}

/** A motif cropped into the tile's corner: clipped by the tile, never scaled past it. */
function Corner({ item, tint, strength }: { item: GridItem; tint: string; strength: number }) {
  const styles = useThemedStyles(makeStyles)
  const Motif = item.Motif
  return (
    <View style={[styles.corner, { opacity: strength }]} pointerEvents="none">
      <Motif tint={tint} />
    </View>
  )
}

function LeadTile({ item, kicker, icon }: { item: GridItem; kicker: string; icon: 'sunny' | 'moon' | 'flash' }) {
  const styles = useThemedStyles(makeStyles)
  const { colors } = useTheme()
  const s = useHomeStrings()
  const tint = useWorldTint({ slug: item.key, colorKey: item.colorKey })
  const { handlers, animatedStyle } = useAnimatedPress()
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={[item.label, item.caption].filter(Boolean).join(s.grid.commaSeparator)}
      onPress={item.onPress}
      {...handlers}
      style={[styles.lead, { backgroundColor: tint.soft, borderColor: tint.fg }, animatedStyle]}
    >
      <Corner item={item} tint={tint.fg} strength={0.22} />
      <View style={styles.kickerRow}>
        <Ionicons name={icon} size={16} color={colors.ink2} />
        <Text variant="label" color="ink2">
          {kicker}
        </Text>
      </View>
      <View style={styles.leadBody}>
        <Glyph name={item.icon} size={64} color={tint.fg} />
        <View style={styles.flex}>
          <Text variant="heading" numberOfLines={2}>
            {item.label}
          </Text>
          <Text variant="bodySmall" color="ink2" numberOfLines={1}>
            {item.caption}
          </Text>
        </View>
      </View>
    </AnimatedPressable>
  )
}

function Tile({ item, weight, tall, wide }: { item: GridItem; weight: number; tall: boolean; wide: boolean }) {
  const styles = useThemedStyles(makeStyles)
  const s = useHomeStrings()
  const tint = useWorldTint({ slug: item.key, colorKey: item.colorKey })
  const { handlers, animatedStyle } = useAnimatedPress()
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={[item.label, item.caption].filter(Boolean).join(s.grid.commaSeparator)}
      onPress={item.onPress}
      {...handlers}
      style={[
        styles.tile,
        { flex: weight, backgroundColor: tint.soft, borderColor: tint.soft },
        wide ? styles.wideTile : tall ? styles.tall : styles.short,
        animatedStyle,
      ]}
    >
      <Corner item={item} tint={tint.fg} strength={0.26} />
      <Glyph name={item.icon} size={wide ? 44 : tall ? 56 : 44} color={tint.fg} />
      <View style={wide ? styles.flex : undefined}>
        <Text variant="sectionHeading" numberOfLines={2}>
          {item.label}
        </Text>
        <Text variant="caption" color="ink2" numberOfLines={1}>
          {item.caption}
        </Text>
      </View>
    </AnimatedPressable>
  )
}

/** An empty category: same tint and motif as its world, at lower strength, in a compact row. */
function ComingTile({ item }: { item: GridItem }) {
  const styles = useThemedStyles(makeStyles)
  const s = useHomeStrings()
  const tint = useWorldTint({ slug: item.key, colorKey: item.colorKey })
  const { handlers, animatedStyle } = useAnimatedPress()
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={[item.label, item.caption].filter(Boolean).join(s.grid.commaSeparator)}
      onPress={item.onPress}
      {...handlers}
      style={[styles.comingTile, { backgroundColor: tint.soft }, animatedStyle]}
    >
      <Corner item={item} tint={tint.fg} strength={0.14} />
      <Glyph name={item.icon} size={26} color={tint.fg} />
      <View style={styles.flex}>
        <Text variant="label" dense numberOfLines={1}>
          {item.label}
        </Text>
        <Text variant="micro" color="ink2" numberOfLines={1}>
          {item.caption}
        </Text>
      </View>
    </AnimatedPressable>
  )
}

const GAP = space.md

const makeStyles = (_t: Theme) =>
  StyleSheet.create({
    flex: { flex: 1 },
    grid: { gap: GAP },
    row: { flexDirection: 'row', gap: GAP },
    lead: {
      borderRadius: radius.xl,
      borderWidth: 1,
      padding: space.lg,
      minHeight: 150,
      justifyContent: 'space-between',
      gap: space.md,
      overflow: 'hidden',
    },
    kickerRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs + 2 },
    leadBody: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
    tile: {
      borderRadius: radius.xl,
      borderWidth: 1,
      padding: space.lg,
      justifyContent: 'space-between',
      overflow: 'hidden',
    },
    tall: { minHeight: 176 },
    short: { minHeight: 136 },
    wideTile: { minHeight: 96, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', gap: space.lg },
    // The motif sits in the top-end corner, cut by the tile's own edge.
    corner: { position: 'absolute', top: -space.xl, end: -space.xl },
    coming: { gap: space.md, marginTop: space.lg },
    comingGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
    comingTile: {
      flexBasis: '48%',
      flexGrow: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      minHeight: 60,
      paddingHorizontal: space.lg,
      paddingVertical: space.sm,
      borderRadius: radius.lg,
      overflow: 'hidden',
    },
  })
