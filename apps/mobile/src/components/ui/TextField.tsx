import { forwardRef, useState } from 'react'
import {
  StyleSheet,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native'
import {
  radius,
  space,
  typeScale,
  useTheme,
  useThemedStyles,
  type Theme,
} from '@/theme'
import { Text } from './Text'

export interface TextFieldProps
  extends Omit<TextInputProps, 'style' | 'value' | 'onChangeText'> {
  label?: string
  value: string
  onChangeText: (value: string) => void
  helper?: string
  /** Shows a danger border and a caption under the field. */
  error?: string
  /** Phones and numbers: left-to-right, left aligned. */
  ltr?: boolean
  style?: StyleProp<ViewStyle>
}

/** Labelled input: surface, sm radius, 52+ high (multiline grows), 1px separator border, 2px brandText border when focused, danger border on error. */
export const TextField = forwardRef<TextInput, TextFieldProps>(
  function TextField(
    {
      label,
      value,
      onChangeText,
      helper,
      error,
      ltr = false,
      multiline = false,
      editable = true,
      onFocus,
      onBlur,
      style,
      ...input
    },
    ref,
  ) {
    const { colors } = useTheme()
    const styles = useThemedStyles(makeStyles)
    const [focused, setFocused] = useState(false)
    const hasError = !!error
    return (
      <View style={[styles.wrap, style]}>
        {label ? (
          <Text variant="label">
            {label}
          </Text>
        ) : null}
        <TextInput
          ref={ref}
          value={value}
          onChangeText={onChangeText}
          editable={editable}
          multiline={multiline}
          placeholderTextColor={colors.ink3}
          accessibilityLabel={label ?? input.placeholder}
          accessibilityHint={hasError ? error : undefined}
          accessibilityState={{ disabled: !editable }}
          onFocus={(e) => {
            setFocused(true)
            onFocus?.(e)
          }}
          onBlur={(e) => {
            setFocused(false)
            onBlur?.(e)
          }}
          style={[
            styles.input,
            multiline && styles.multiline,
            ltr
              ? { writingDirection: 'ltr', textAlign: 'left' }
              : { writingDirection: 'rtl', textAlign: 'right' },
            hasError
              ? styles.errorBorder
              : focused
                ? styles.focusBorder
                : styles.idleBorder,
            !editable && styles.disabled,
          ]}
          {...input}
        />
        {hasError ? (
          <Text
            variant="caption"
            color="danger"
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
          >
            {error}
          </Text>
        ) : helper ? (
          <Text variant="caption" color="ink2">
            {helper}
          </Text>
        ) : null}
      </View>
    )
  },
)

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    wrap: { gap: space.xs + 2 },
    input: {
      ...typeScale.body,
      minHeight: 52,
      borderRadius: radius.sm,
      paddingHorizontal: space.lg,
      paddingVertical: space.sm,
      color: t.colors.ink,
      backgroundColor: t.colors.surface,
    },
    multiline: { minHeight: 96, textAlignVertical: 'top', paddingTop: space.md },
    idleBorder: { borderWidth: 1, borderColor: t.colors.separator },
    focusBorder: { borderWidth: 2, borderColor: t.colors.brandText },
    errorBorder: { borderWidth: 1, borderColor: t.colors.danger },
    disabled: { opacity: 0.5 },
  })
