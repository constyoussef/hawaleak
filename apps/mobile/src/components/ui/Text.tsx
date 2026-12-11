import { StyleSheet, Text as RNText, useWindowDimensions, type TextProps } from 'react-native'
import { bleedStyle, typeScale, useTheme, type Palette, type TypeVariant } from '@/theme'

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
  allowFontScaling,
  ...props
}: AppTextProps) {
  const { colors } = useTheme()
  const { fontScale } = useWindowDimensions()
  const maxScale = maxFontSizeMultiplier ?? (dense ? DENSE_MAX : undefined)
  const base = [typeScale[variant], { color: colors[color] }, style]
  // Effective scale the OS will apply to this text (capped like RN does).
  const scale =
    allowFontScaling === false
      ? 1
      : maxScale
        ? Math.min(fontScale, maxScale)
        : fontScale
  // Arabic glyphs reach past the line box and iOS clips to it: grow the box
  // (padding) and cancel with negative margin. See theme/textBleed.ts.
  const bleed = bleedStyle(StyleSheet.flatten(base) as Record<string, unknown>, scale)
  return (
    <RNText
      maxFontSizeMultiplier={maxScale}
      allowFontScaling={allowFontScaling}
      style={bleed ? [base, bleed] : base}
      {...props}
    />
  )
}

/** Old name; existing imports keep working. */
export const AppText = Text
