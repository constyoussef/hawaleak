import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import { radius, space, useThemedStyles, type Theme } from '@/theme'
import { haptics } from '@/lib/haptics'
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

/** Pill track on surface2 (4 padding); the selected segment is a surface pill with card elevation. */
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
            onPress={() => {
              if (!selected) haptics.selection()
              onChange(o.value)
            }}
            style={[styles.segment, selected && styles.selected]}
          >
            <Text variant="label" color={selected ? 'ink' : 'ink2'} dense>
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
      flexWrap: 'wrap',
      backgroundColor: t.colors.surface2,
      borderRadius: radius.pill,
      padding: space.xs,
      gap: space.xs,
    },
    // Segments size to their words (never an ellipsis on a choice); the track wraps when they do not fit.
    segment: {
      flexGrow: 1,
      flexShrink: 0,
      minHeight: 44,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.pill,
      paddingHorizontal: space.sm,
    },
    selected: { backgroundColor: t.colors.surface, ...t.elevation.card },
  })
