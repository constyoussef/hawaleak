import { Text as RNText, type TextProps } from 'react-native'
import { typeScale, useTheme, type Palette, type TypeVariant } from '@/theme'

/** Palette keys that are text colours (not fills or surfaces). */
export type TextColor = Extract<
  keyof Palette,
  | 'ink'
  | 'ink2'
  | 'ink3'
  | 'brand'
  | 'brandText'
  | 'accent'
  | 'onBrand'
  | 'open'
  | 'closingSoon'
  | 'closed'
  | 'danger'
  | 'info'
  | 'success'
  | 'warning'
>

export interface AppTextProps extends TextProps {
  variant?: TypeVariant
  color?: TextColor
  /** Caps system font scaling at 1.3 for tight UI (chips, tab labels). Body text stays uncapped. */
  dense?: boolean
}

const DENSE_MAX = 1.3

/** Text in a type-scale variant (Mada: Alexandria for display and numerals, IBM Plex Sans Arabic for text; weight baked into the family) and a palette colour. */
export function Text({
  variant = 'body',
  color = 'ink',
  dense = false,
  style,
  maxFontSizeMultiplier,
  ...props
}: AppTextProps) {
  const { colors } = useTheme()
  return (
    <RNText
      maxFontSizeMultiplier={maxFontSizeMultiplier ?? (dense ? DENSE_MAX : undefined)}
      style={[typeScale[variant], { color: colors[color] }, style]}
      {...props}
    />
  )
}

/** Old name; existing imports keep working. */
export const AppText = Text
