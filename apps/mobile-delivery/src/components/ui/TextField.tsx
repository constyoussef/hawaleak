import { TextInput, View, type TextInputProps } from 'react-native'
import { radius, space, typeStyle, useTheme } from '@/theme'
import { AppText } from './AppText'

interface TextFieldProps extends Omit<TextInputProps, 'editable'> {
  label: string
  disabled?: boolean
}

export function TextField({ label, disabled, style, ...rest }: TextFieldProps) {
  const { colors } = useTheme()
  return (
    <View style={{ gap: space.xs }}>
      <AppText variant="label" tone="ink2">
        {label}
      </AppText>
      <TextInput
        {...rest}
        accessibilityLabel={label}
        accessibilityState={{ disabled: !!disabled }}
        editable={!disabled}
        placeholderTextColor={colors.ink3}
        style={[
          typeStyle('body'),
          {
            minHeight: 48,
            paddingHorizontal: space.lg,
            borderRadius: radius.md,
            borderWidth: 1,
            borderColor: colors.separator,
            backgroundColor: disabled ? colors.surface2 : colors.surface,
            color: disabled ? colors.ink3 : colors.ink,
            textAlign: 'right',
          },
          style,
        ]}
      />
    </View>
  )
}
