import { Text, type TextProps } from 'react-native'
import { typeStyle, useTheme, type TypeVariant } from '@/theme'

/** `cash` is amber and means money to collect, nothing else; `danger` means danger only. */
export type Tone = 'ink' | 'ink2' | 'ink3' | 'brand' | 'danger' | 'cash' | 'pickup' | 'onBrand'

interface AppTextProps extends TextProps {
  variant?: TypeVariant
  tone?: Tone
  center?: boolean
}

export function AppText({ variant = 'body', tone = 'ink', center, style, ...rest }: AppTextProps) {
  const { colors } = useTheme()
  const color = {
    ink: colors.ink,
    ink2: colors.ink2,
    ink3: colors.ink3,
    brand: colors.brandText,
    danger: colors.danger,
    cash: colors.closingSoon,
    pickup: colors.open,
    onBrand: colors.onBrand,
  }[tone]
  return (
    <Text
      {...rest}
      style={[typeStyle(variant), { color, textAlign: center ? 'center' : 'auto' }, style]}
    />
  )
}
