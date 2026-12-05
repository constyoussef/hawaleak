import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import { radius, space, useThemedStyles, type Theme } from '@/theme'
import { Text } from './Text'

export interface SegmentOption<T extends string> {
  value: T
  label: string
}

export interface SegmentedControlProps<T extends string> {
  options: readonly SegmentOption<T>[]
  value: T
  onChange: (value: T) => void
  style?: StyleProp<ViewStyle>
}

/** Segments on a surface2 track; the selected one is a raised surface. */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  style,
}: SegmentedControlProps<T>) {
  const styles = useThemedStyles(makeStyles)
  return (
    <View accessibilityRole="radiogroup" style={[styles.track, style]}>
      {options.map((o) => {
        const selected = o.value === value
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            onPress={() => onChange(o.value)}
            style={[styles.segment, selected && styles.selected]}
          >
            <Text variant="label" color={selected ? 'ink' : 'ink2'} dense numberOfLines={1}>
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
    track: {
      flexDirection: 'row',
      backgroundColor: t.colors.surface2,
      borderRadius: radius.md,
      padding: space.xs,
      gap: space.xs,
    },
    segment: {
      flex: 1,
      minHeight: 40,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.md - 4,
      paddingHorizontal: space.sm,
    },
    selected: { backgroundColor: t.colors.surface, ...t.elevation.card },
  })
