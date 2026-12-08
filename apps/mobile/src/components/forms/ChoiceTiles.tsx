import { Pressable, StyleSheet, View } from 'react-native'
import { CategoryIcon, Text, type IconName } from '@/components/ui'
import { radius, space, useThemedStyles, type Theme } from '@/theme'

export interface ChoiceTile<T extends string> {
  value: T
  label: string
  icon: IconName
  /** Category accent for the icon; neutral when absent. */
  colorKey?: string
}

export interface ChoiceTilesProps<T extends string> {
  options: readonly ChoiceTile<T>[]
  value: T | null | undefined
  onChange: (value: T) => void
}

/** Single choice as a 3-column grid of icon tiles (place type, specialty). */
export function ChoiceTiles<T extends string>({ options, value, onChange }: ChoiceTilesProps<T>) {
  const styles = useThemedStyles(makeStyles)
  return (
    <View accessibilityRole="radiogroup" style={styles.grid}>
      {options.map((o) => {
        const selected = o.value === value
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityLabel={o.label}
            accessibilityState={{ selected }}
            onPress={() => onChange(o.value)}
            style={({ pressed }) => [
              styles.tile,
              selected && styles.selected,
              pressed && styles.pressed,
            ]}
          >
            <CategoryIcon icon={o.icon} colorKey={o.colorKey} size={40} />
            <Text
              variant="label"
              color={selected ? 'brand' : 'ink'}
              dense
              numberOfLines={1}
            >
              {o.label}
            </Text>
          </Pressable>
        )
      })}
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
    tile: {
      width: '31.5%',
      minHeight: 88,
      alignItems: 'center',
      justifyContent: 'center',
      gap: space.xs,
      padding: space.sm,
      borderRadius: radius.md,
      backgroundColor: t.colors.surface,
      borderWidth: 2,
      borderColor: t.colors.surface,
    },
    selected: { borderColor: t.colors.brand, backgroundColor: t.colors.brandSoft },
    pressed: { backgroundColor: t.colors.surface3 },
  })
