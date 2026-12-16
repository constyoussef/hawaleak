import { View, type ViewProps } from 'react-native'
import { radius, space, useTheme } from '@/theme'

export function Surface({ style, ...rest }: ViewProps) {
  const { colors } = useTheme()
  return (
    <View
      {...rest}
      style={[
        {
          backgroundColor: colors.surface,
          borderRadius: radius.xl,
          borderWidth: 1,
          borderColor: colors.separator,
          padding: space.lg,
        },
        style,
      ]}
    />
  )
}
