import { View, type ViewProps } from 'react-native'
import { radius, space, useTheme } from '@/theme'

interface Props extends ViewProps {
  /** Soft inner padding; on by default. */
  padded?: boolean
}

/** A glass panel in Night, a white one in Day: a light hairline, no shadow. */
export function Surface({ padded = true, style, ...rest }: Props) {
  const { colors } = useTheme()
  return (
    <View
      {...rest}
      style={[
        {
          backgroundColor: colors.panel,
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: colors.panelBorder,
          padding: padded ? space.lg : 0,
          overflow: 'hidden',
        },
        style,
      ]}
    />
  )
}
