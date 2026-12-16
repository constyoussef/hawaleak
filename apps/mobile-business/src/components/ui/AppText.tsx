import { Text, type TextProps } from 'react-native'
import { typeScale, useTheme, type TypeVariant } from '@/theme'

type Tone = 'ink' | 'ink2' | 'ink3' | 'brand' | 'danger' | 'live' | 'gold'

interface Props extends TextProps {
  variant?: TypeVariant
  tone?: Tone
  center?: boolean
}

export function AppText({ variant = 'body', tone = 'ink', center, style, ...rest }: Props) {
  const { colors } = useTheme()
  const color =
    tone === 'brand' ? colors.brandText : tone === 'live' ? colors.liveText : tone === 'gold' ? colors.goldText : colors[tone]
  return (
    <Text
      {...rest}
      style={[typeScale[variant], { color, textAlign: center ? 'center' : 'auto' }, style]}
    />
  )
}
