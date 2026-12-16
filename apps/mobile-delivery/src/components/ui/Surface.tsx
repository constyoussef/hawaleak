import { View, type ViewProps } from 'react-native'
import { radius, space, useTheme } from '@/theme'

/** A glass panel: opaque surface, a light hairline and a sheen across the top (no grey box). */
export function Surface({ style, children, ...rest }: ViewProps) {
  const { colors } = useTheme()
  return (
    <View
      {...rest}
      style={[
        {
          backgroundColor: colors.surface,
          borderRadius: radius.xl,
          borderWidth: 1,
          borderColor: colors.hairline,
          padding: space.lg,
          overflow: 'hidden',
        },
        style,
      ]}
    >
      <View
        pointerEvents="none"
        style={{ position: 'absolute', top: 0, start: 0, end: 0, height: 56, backgroundColor: colors.sheen, opacity: 0.55 }}
      />
      {children}
    </View>
  )
}
