import { ScrollView, StyleSheet } from 'react-native'
import { MaterialCommunityIcons } from '@expo/vector-icons'
import type { AttributeOption } from '@hawaleak/types'
import { useLocale } from '@hawaleak/i18n'
import { Text } from '@/components/ui'
import { useRestaurantsStrings } from '@/i18n/restaurants'
import { AnimatedPressable, useAnimatedPress } from '@/components/ui/usePress'
import { haptics } from '@/lib/haptics'
import {
  GLASS,
  radius,
  space,
  useTheme,
  useThemedStyles,
  type Theme,
} from '@/theme'
import { ALL_CUISINES_GLYPH, cuisineGlyph, type CuisineGlyph } from './cuisines'
import { Glass } from '@/components/worlds/shared/Glass'
import { linear } from '@/theme/gradients'

export interface CuisineTilesProps {
  /** The options of the category's `cuisine` field (data, not hardcoded). */
  options: AttributeOption[]
  /** The selected option value; null = all. */
  value: string | null
  /** Picking the selected tile again passes null. */
  onChange: (value: string | null) => void
}

/** Tile size: icon 30 above a one-line label. */
const TILE_W = 84
const TILE_H = 96

/** A horizontal row of cuisine tiles: "All" first, then one per option. The selected tile is the amber gradient. */
export function CuisineTiles({ options, value, onChange }: CuisineTilesProps) {
  const styles = useThemedStyles(makeStyles)
  const { locale } = useLocale()
  const t = useRestaurantsStrings()
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.scroll}
      contentContainerStyle={styles.row}
    >
      <Tile
        label={t.allCuisines}
        glyph={ALL_CUISINES_GLYPH}
        selected={value === null}
        onPress={() => onChange(null)}
      />
      {options.map((o) => (
        <Tile
          key={o.value}
          label={locale === 'en' ? o.labelEn || o.labelAr : o.labelAr}
          glyph={cuisineGlyph(o.value)}
          selected={value === o.value}
          onPress={() => onChange(value === o.value ? null : o.value)}
        />
      ))}
    </ScrollView>
  )
}

function Tile({
  label,
  glyph,
  selected,
  onPress,
}: {
  label: string
  glyph: CuisineGlyph
  selected: boolean
  onPress: () => void
}) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const { handlers, animatedStyle } = useAnimatedPress()
  const press = () => {
    haptics.selection()
    onPress()
  }
  const content = (
    <>
      <MaterialCommunityIcons
        name={glyph}
        size={30}
        color={selected ? colors.onBrand : colors.brandText}
      />
      <Text
        variant="label"
        color={selected ? 'onBrand' : 'ink'}
        dense
        numberOfLines={1}
      >
        {label}
      </Text>
    </>
  )
  if (selected) {
    return (
      <AnimatedPressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected: true }}
        onPress={press}
        {...handlers}
        style={[styles.tile, styles.selected, animatedStyle]}
      >
        {content}
      </AnimatedPressable>
    )
  }
  return (
    <Glass
      radius={radius.xl}
      accessibilityLabel={label}
      accessibilityState={{ selected: false }}
      onPress={press}
      style={styles.tile}
    >
      {content}
    </Glass>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    scroll: { flexGrow: 0 },
    row: { flexDirection: 'row', gap: space.md, paddingHorizontal: space.lg },
    tile: {
      width: TILE_W,
      height: TILE_H,
      alignItems: 'center',
      justifyContent: 'center',
      gap: space.sm,
      paddingHorizontal: space.xs,
    },
    selected: {
      borderRadius: radius.xl,
      backgroundColor: t.colors.brand,
      experimental_backgroundImage: linear('to bottom', [
        [GLASS.tileTop, '0%'],
        [GLASS.tileBottom, '100%'],
      ]),
    },
  })
