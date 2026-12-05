import { Text, type TextProps } from 'react-native'
import { typeScale, useTheme, type Palette, type TypeVariant } from '@/theme'

export type TextColor = Exclude<keyof Palette, 'category' | 'categoryNeutral'>

export interface AppTextProps extends TextProps {
  variant?: TypeVariant
  color?: TextColor
}

/** Text in a type-scale variant (IBM Plex Sans Arabic, weight baked into the family) and a palette colour. */
export function AppText({
  variant = 'body',
  color = 'ink',
  style,
  ...props
}: AppTextProps) {
  const { colors } = useTheme()
  return (
    <Text
      style={[
        typeScale[variant],
        { color: colors[color], writingDirection: 'rtl' },
        style,
      ]}
      {...props}
    />
  )
}
