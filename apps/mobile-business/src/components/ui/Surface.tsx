import { View, type ViewProps } from 'react-native'
import { radius, space, useTheme } from '@/theme'

interface Props extends ViewProps {
  /** Soft inner padding; on by default. */
  padded?: boolean
}

/** A quiet block on the canvas: a hairline, never a shadow, so Night keeps its structure. */
export function Surface({ padded = true, style, ...rest }: Props) {
  const { colors } = useTheme()
  return (
    <View
      {...rest}
      style={[
        {
          backgroundColor: colors.surface,
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: colors.separator,
          padding: padded ? space.lg : 0,
          overflow: 'hidden',
        },
        style,
      ]}
    />
  )
}
