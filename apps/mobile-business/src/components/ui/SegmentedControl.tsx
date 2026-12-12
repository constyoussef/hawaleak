import { Pressable, View } from 'react-native'
import { radius, space, useTheme } from '@/theme'
import { AppText } from './AppText'

interface Props<T extends string> {
  options: readonly { value: T; label: string }[]
  value: T
  onChange: (v: T) => void
}

/** A row of mutually exclusive choices. */
export function SegmentedControl<T extends string>({ options, value, onChange }: Props<T>) {
  const { colors } = useTheme()
  return (
    <View
      accessibilityRole="radiogroup"
      style={{
        flexDirection: 'row',
        backgroundColor: colors.surface2,
        borderRadius: radius.md,
        padding: space.xs,
        gap: space.xs,
      }}
    >
      {options.map((o) => {
        const selected = o.value === value
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            onPress={() => onChange(o.value)}
            style={{
              flex: 1,
              minHeight: 40,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: radius.sm,
              backgroundColor: selected ? colors.surface : 'transparent',
            }}
          >
            <AppText variant="label" style={{ color: selected ? colors.ink : colors.ink2 }}>
              {o.label}
            </AppText>
          </Pressable>
        )
      })}
    </View>
  )
}
