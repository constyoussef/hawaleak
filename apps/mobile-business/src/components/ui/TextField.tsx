import { TextInput, View, type TextInputProps } from 'react-native'
import { FONT, radius, space, useTheme } from '@/theme'
import { AppText } from './AppText'

interface Props extends TextInputProps {
  label: string
  /** Not editable: dimmed, no keyboard. */
  disabled?: boolean
}

export function TextField({ label, disabled, style, ...rest }: Props) {
  const { colors } = useTheme()
  return (
    <View style={{ gap: space.xs }}>
      <AppText variant="label" tone="ink2">
        {label}
      </AppText>
      <TextInput
        accessibilityLabel={label}
        accessibilityState={{ disabled: !!disabled }}
        editable={!disabled}
        placeholderTextColor={colors.ink3}
        textAlign="right"
        {...rest}
        style={[
          {
            minHeight: 48,
            borderRadius: radius.md,
            borderWidth: 1,
            borderColor: colors.separator,
            backgroundColor: disabled ? colors.surface2 : colors.surface,
            color: colors.ink,
            paddingHorizontal: space.lg,
            fontFamily: FONT.regular,
            fontSize: 16,
            opacity: disabled ? 0.6 : 1,
          },
          style,
        ]}
      />
    </View>
  )
}
