import { useState } from 'react'
import { Pressable, StyleSheet, View, type LayoutChangeEvent, type ViewStyle } from 'react-native'
import type { Category } from '@hawaleak/types'
import { useLocale } from '@hawaleak/i18n'
import { Arc, CategoryIcon, Text, useCategoryAccent } from '@/components/ui'
import { usePlaceStrings } from '@/i18n/place'
import { radius, space, useThemedStyles, type Theme } from '@/theme'

const COLUMNS = 4
const GAP = space.sm
const DOCTORS = 'doctors'

interface TileItem {
  key: string
  label: string
  icon: string
  colorKey: string
  onPress: () => void
}

/**
 * Category tiles in a 4-column grid: literal icon + word, one accent colour
 * each. `featured` (a category slug, or 'doctors') moves that tile first and
 * makes it span two columns, with its word set larger and a faint arc.
 */
export function CategoryTiles({
  categories,
  onPress,
  onDoctorsPress,
  featured,
}: {
  categories: Category[]
  onPress: (category: Category) => void
  /** When set, a doctors tile follows the first category that has doctors. */
  onDoctorsPress?: () => void
  /** A category slug, or 'doctors': shown first, two columns wide. */
  featured?: string
}) {
  const styles = useThemedStyles(makeStyles)
  const { locale } = useLocale()
  const t = usePlaceStrings()
  const [width, setWidth] = useState(0)
  const firstDoctors = onDoctorsPress
    ? categories.find((x) => x.supportsDoctors)?.id
    : undefined
  const items = categories.flatMap((c): TileItem[] => {
    const main: TileItem = {
      key: c.slug,
      label: locale === 'en' ? c.pluralEn || c.pluralAr : c.pluralAr,
      icon: c.icon,
      colorKey: c.colorKey,
      onPress: () => onPress(c),
    }
    if (!onDoctorsPress || c.id !== firstDoctors) return [main]
    return [
      main,
      { key: DOCTORS, label: t.doctorsTile, icon: 'people', colorKey: c.colorKey, onPress: onDoctorsPress },
    ]
  })
  const lead = featured ? items.find((i) => i.key === featured) : undefined
  const ordered = lead ? [lead, ...items.filter((i) => i !== lead)] : items

  // Exact column widths once measured; percentages for the first frame.
  const unit = width > 0 ? (width - GAP * (COLUMNS - 1)) / COLUMNS : 0
  const sizeFor = (wide: boolean): ViewStyle =>
    unit > 0
      ? { width: wide ? unit * 2 + GAP : unit }
      : { width: wide ? '47%' : '22.5%' }
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)

  return (
    <View style={styles.grid} onLayout={onLayout}>
      {ordered.map((item) =>
        item === lead ? (
          <FeaturedTile key={item.key} item={item} style={sizeFor(true)} />
        ) : (
          <Pressable
            key={item.key}
            style={[styles.tile, styles.plain, sizeFor(false)]}
            onPress={item.onPress}
            accessibilityRole="button"
            accessibilityLabel={item.label}
          >
            <CategoryIcon icon={item.icon} colorKey={item.colorKey} size={40} />
            <Text variant="label" dense numberOfLines={2} style={styles.label}>
              {item.label}
            </Text>
          </Pressable>
        ),
      )}
    </View>
  )
}

function FeaturedTile({
  item,
  style,
}: {
  item: TileItem
  style: ViewStyle
}) {
  const styles = useThemedStyles(makeStyles)
  const accent = useCategoryAccent(item.colorKey)
  return (
    <Pressable
      style={[styles.tile, styles.featured, style]}
      onPress={item.onPress}
      accessibilityRole="button"
      accessibilityLabel={item.label}
    >
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={styles.clip}
      >
        <Arc
          size={110}
          thickness={3}
          tint={accent.fg}
          opacity={0.35}
          rotate={135}
          style={styles.arc}
        />
      </View>
      <CategoryIcon icon={item.icon} colorKey={item.colorKey} size={40} />
      <Text variant="sectionHeading" numberOfLines={2}>
        {item.label}
      </Text>
    </Pressable>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
    tile: {
      minHeight: 96,
      borderRadius: radius.lg,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.separator,
      ...t.elevation.card,
    },
    plain: {
      alignItems: 'center',
      justifyContent: 'center',
      gap: space.sm,
      paddingHorizontal: space.xs,
    },
    featured: {
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      padding: space.md,
    },
    clip: { ...StyleSheet.absoluteFill, borderRadius: radius.lg, overflow: 'hidden' },
    arc: { position: 'absolute', bottom: -55, end: -35 },
    label: { textAlign: 'center' },
  })
