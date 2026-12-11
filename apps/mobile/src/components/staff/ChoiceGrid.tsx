import { Pressable, StyleSheet, View } from 'react-native'
import { CategoryIcon, Text, type IconName } from '@/components/ui'
import { radius, space, useThemedStyles, type Theme } from '@/theme'

export interface ChoiceOption<T extends string> {
  value: T
  label: string
  icon: IconName
  /** Category accent for the icon; neutral when absent. */
  colorKey?: string
}

export interface ChoiceGridProps<T extends string> {
  options: readonly ChoiceOption<T>[]
  value: T | null | undefined
  onChange: (value: T) => void
}

/** Single choice as a 3-column grid of icon tiles (place type): selected = brandSoft with a 2px brandText border. */
export function ChoiceGrid<T extends string>({ options, value, onChange }: ChoiceGridProps<T>) {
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
            <CategoryIcon icon={o.icon} colorKey={o.colorKey} size={36} />
            <Text variant="label" color={selected ? 'brandText' : 'ink'} dense numberOfLines={1}>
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
      minHeight: 80,
      alignItems: 'center',
      justifyContent: 'center',
      gap: space.xs,
      padding: space.sm,
      borderRadius: radius.lg,
      backgroundColor: t.colors.surface,
      borderWidth: 2,
      borderColor: t.colors.separator,
    },
    selected: { borderColor: t.colors.brandText, backgroundColor: t.colors.brandSoft },
    pressed: { backgroundColor: t.colors.surface2 },
  })
