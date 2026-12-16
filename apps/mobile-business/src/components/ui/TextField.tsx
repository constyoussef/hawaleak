import { useState } from 'react'
import { TextInput, View, type TextInputProps } from 'react-native'
import { radius, space, typeScale, useTheme } from '@/theme'
import { AppText } from './AppText'

interface Props extends TextInputProps {
  label: string
  /** Not editable: dimmed, no keyboard. */
  disabled?: boolean
}

export function TextField({ label, disabled, style, ...rest }: Props) {
  const { colors } = useTheme()
  const [focused, setFocused] = useState(false)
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
        onFocus={(e) => {
          setFocused(true)
          rest.onFocus?.(e)
        }}
        onBlur={(e) => {
          setFocused(false)
          rest.onBlur?.(e)
        }}
        style={[
          {
            minHeight: 48,
            borderRadius: radius.md,
            borderWidth: focused ? 2 : 1,
            borderColor: focused ? colors.brand : colors.separator,
            backgroundColor: disabled ? colors.surface2 : colors.surface,
            color: colors.ink,
            paddingHorizontal: focused ? space.lg - 1 : space.lg,
            fontFamily: typeScale.body.fontFamily,
            fontSize: typeScale.body.fontSize,
            opacity: disabled ? 0.6 : 1,
          },
          style,
        ]}
      />
    </View>
  )
}
