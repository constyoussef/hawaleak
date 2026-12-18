import { ScrollView, StyleSheet } from 'react-native'
import { CategoryIcon, Text, useCategoryAccent } from '@/components/ui'
import { AnimatedPressable, useAnimatedPress } from '@/components/ui/usePress'
import { useHomeStrings } from '@/i18n/home'
import { radius, space, useTheme, useThemedStyles, withAlpha, type Theme } from '@/theme'
import type { GridItem } from './CategoryGrid'

/**
 * Every category as one horizontally scrolling row of pills: the icon in the
 * category tint, then the plural name. A category with no places yet stays,
 * muted, and still opens its world. Counts are spoken, not shown.
 */
export function CategoryChips({ items, margin }: { items: GridItem[]; margin: number }) {
  const s = useHomeStrings()
  const styles = useThemedStyles(makeStyles)
  return (
    <ScrollView
      testID="home-category-chips"
      accessibilityLabel={s.categoriesLabel}
      horizontal
      showsHorizontalScrollIndicator={false}
      // Bleeds to the screen edges so chips scroll under the margin.
      style={{ marginHorizontal: -margin }}
      contentContainerStyle={[styles.row, { paddingHorizontal: margin }]}
    >
      {items.map((item) => (
        <CategoryChip key={item.key} item={item} />
      ))}
    </ScrollView>
  )
}

function CategoryChip({ item }: { item: GridItem }) {
  const styles = useThemedStyles(makeStyles)
  const { colors } = useTheme()
  const s = useHomeStrings()
  const { handlers, animatedStyle } = useAnimatedPress()
  const accent = useCategoryAccent(item.colorKey)
  const muted = item.count === 0 && !item.unknown
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={[item.label, item.caption].filter(Boolean).join(s.grid.commaSeparator)}
      onPress={item.onPress}
      hitSlop={{ top: 2, bottom: 2 }}
      {...handlers}
      style={[
        styles.chip,
        {
          backgroundColor: muted ? colors.surface2 : accent.bg,
          borderColor: muted ? colors.separator : withAlpha(accent.fg, 0.32),
        },
        muted && styles.muted,
        animatedStyle,
      ]}
    >
      <CategoryIcon icon={item.icon} colorKey={muted ? undefined : item.colorKey} size={24} />
      <Text variant="label" dense color={muted ? 'ink3' : 'ink'} numberOfLines={1}>
        {item.label}
      </Text>
    </AnimatedPressable>
  )
}

const makeStyles = (_t: Theme) =>
  StyleSheet.create({
    row: { gap: space.sm, alignItems: 'center' },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      height: 40,
      paddingStart: space.xs,
      paddingEnd: space.md,
      borderRadius: radius.pill,
      borderWidth: 1,
    },
    muted: { opacity: 0.7 },
  })
