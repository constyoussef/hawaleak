import { Text, type TextProps } from 'react-native'
import { typeStyle, useTheme, type TypeVariant } from '@/theme'

type Tone = 'ink' | 'ink2' | 'ink3' | 'brand' | 'danger'

interface AppTextProps extends TextProps {
  variant?: TypeVariant
  tone?: Tone
  center?: boolean
}

export function AppText({ variant = 'body', tone = 'ink', center, style, ...rest }: AppTextProps) {
  const { colors } = useTheme()
  const color = tone === 'brand' ? colors.brandText : colors[tone]
  return (
    <Text
      {...rest}
      style={[typeStyle(variant), { color, textAlign: center ? 'center' : 'auto' }, style]}
    />
  )
}
