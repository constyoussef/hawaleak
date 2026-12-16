import { useState } from 'react'
import { TextInput, View, type TextInputProps } from 'react-native'
import { radius, space, typeStyle, useTheme } from '@/theme'
import { AppText } from './AppText'

interface TextFieldProps extends Omit<TextInputProps, 'editable'> {
  label: string
  disabled?: boolean
  /** Phone numbers and codes read left to right even inside Arabic. */
  ltr?: boolean
}

export function TextField({ label, disabled, ltr, style, onFocus, onBlur, multiline, ...rest }: TextFieldProps) {
  const { colors } = useTheme()
  const [focused, setFocused] = useState(false)
  return (
    <View style={{ gap: space.sm }}>
      <AppText variant="label" tone="ink2">
        {label}
      </AppText>
      <TextInput
        {...rest}
        multiline={multiline}
        accessibilityLabel={label}
        accessibilityState={{ disabled: !!disabled }}
        editable={!disabled}
        placeholderTextColor={colors.ink3}
        onFocus={(e) => {
          setFocused(true)
          onFocus?.(e)
        }}
        onBlur={(e) => {
          setFocused(false)
          onBlur?.(e)
        }}
        style={[
          typeStyle('bodyLarge'),
          {
            minHeight: multiline ? 112 : 64,
            paddingHorizontal: space.lg,
            paddingVertical: multiline ? space.md : 0,
            textAlignVertical: multiline ? 'top' : 'center',
            borderRadius: radius.lg,
            borderWidth: 2,
            borderColor: focused ? colors.brandEdge : colors.separator,
            backgroundColor: disabled ? colors.surface2 : colors.surface,
            color: disabled ? colors.ink3 : colors.ink,
            textAlign: ltr ? 'left' : 'right',
            writingDirection: ltr ? 'ltr' : 'rtl',
          },
          style,
        ]}
      />
    </View>
  )
}
