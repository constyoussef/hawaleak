import { useState } from 'react'
import {
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useLocale } from '@hawaleak/i18n'
import { useUiStrings } from '@/i18n/ui'
import {
  radius,
  space,
  typeScale,
  useTheme,
  useThemedStyles,
  type Theme,
} from '@/theme'
import { Text } from './Text'
import { AnimatedPressable, useAnimatedPress } from './usePress'

interface BaseProps {
  placeholder: string
  style?: StyleProp<ViewStyle>
}
/** Pressable pill (home): tapping opens the search screen. */
interface ButtonProps extends BaseProps {
  onPress: () => void
  accessibilityLabel?: string
}
/** Real input (search, map). */
interface InputProps
  extends BaseProps, Omit<TextInputProps, 'style' | 'placeholder'> {
  onPress?: undefined
  /** Trailing element, e.g. a clear or mic button. */
  trailing?: React.ReactNode
}
export type SearchFieldProps = ButtonProps | InputProps

/** Search field: surface, lg radius, 56 high, card elevation, search glyph. Either a button or a TextInput (clear button once filled). */
export function SearchField(props: SearchFieldProps) {
  const { colors } = useTheme()
  const { isRTL } = useLocale()
  const ui = useUiStrings()
  const styles = useThemedStyles(makeStyles)
  const { pressed, handlers, animatedStyle } = useAnimatedPress()
  const [focused, setFocused] = useState(false)

  if (props.onPress) {
    const { onPress, placeholder, accessibilityLabel, style } = props
    return (
      <AnimatedPressable
        accessibilityRole="search"
        accessibilityLabel={accessibilityLabel ?? placeholder}
        onPress={onPress}
        {...handlers}
        style={[styles.pill, pressed && styles.pressed, animatedStyle, style]}
      >
        <Ionicons name="search" size={22} color={colors.ink2} />
        <Text variant="body" color="ink2" style={styles.flex}>
          {placeholder}
        </Text>
      </AnimatedPressable>
    )
  }

  const { placeholder, style, trailing, onFocus, onBlur, ...input } = props
  const filled = typeof input.value === 'string' && input.value.length > 0
  const clearable = filled && !trailing && !!input.onChangeText && input.editable !== false
  return (
    <View style={[styles.pill, focused && styles.focused, style]}>
      <Ionicons name="search" size={22} color={colors.ink2} />
      <TextInput
        placeholder={placeholder}
        placeholderTextColor={colors.ink3}
        style={styles.input}
        textAlign={isRTL ? 'right' : 'left'}
        {...input}
        onFocus={(e) => {
          setFocused(true)
          onFocus?.(e)
        }}
        onBlur={(e) => {
          setFocused(false)
          onBlur?.(e)
        }}
      />
      {clearable ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={ui.clear}
          hitSlop={space.sm}
          onPress={() => input.onChangeText?.('')}
          style={styles.clear}
        >
          <Ionicons name="close-circle" size={20} color={colors.ink2} />
        </Pressable>
      ) : null}
      {trailing}
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm + 2,
      minHeight: 56,
      paddingHorizontal: space.lg,
      borderRadius: radius.lg,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.separator,
      ...t.elevation.card,
    },
    // Border grows to 2px on focus; trim the padding so the content doesn't shift.
    focused: {
      borderWidth: 2,
      borderColor: t.colors.brandText,
      paddingHorizontal: space.lg - 1,
    },
    pressed: { backgroundColor: t.colors.surface2 },
    clear: {
      width: 44,
      height: 44,
      marginVertical: -space.sm,
      marginEnd: -space.sm,
      alignItems: 'center',
      justifyContent: 'center',
    },
    flex: { flex: 1 },
    input: {
      ...typeScale.body,
      flex: 1,
      color: t.colors.ink,
      paddingVertical: space.sm,
    },
  })
