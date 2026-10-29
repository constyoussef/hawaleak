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
import {
  radius,
  space,
  typeScale,
  useTheme,
  useThemedStyles,
  type Theme,
} from '@/theme'
import { AppText } from './AppText'
import { usePress } from './usePress'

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

/** Search pill: surface, raised, search icon. Either a button or a TextInput. */
export function SearchField(props: SearchFieldProps) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const { pressed, handlers } = usePress()

  if (props.onPress) {
    const { onPress, placeholder, accessibilityLabel, style } = props
    return (
      <Pressable
        accessibilityRole="search"
        accessibilityLabel={accessibilityLabel ?? placeholder}
        onPress={onPress}
        {...handlers}
        style={[styles.pill, pressed && styles.pressed, style]}
      >
        <Ionicons name="search" size={22} color={colors.ink2} />
        <AppText variant="body" color="ink2" style={styles.flex}>
          {placeholder}
        </AppText>
      </Pressable>
    )
  }

  const { placeholder, style, trailing, ...input } = props
  return (
    <View style={[styles.pill, style]}>
      <Ionicons name="search" size={22} color={colors.ink2} />
      <TextInput
        placeholder={placeholder}
        placeholderTextColor={colors.ink3}
        style={styles.input}
        textAlign="right"
        {...input}
      />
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
      minHeight: 52,
      paddingHorizontal: space.lg + 2,
      borderRadius: radius.pill,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.hairline,
      ...t.elevation.raised,
    },
    pressed: { backgroundColor: t.colors.surface2 },
    flex: { flex: 1 },
    input: {
      ...typeScale.body,
      flex: 1,
      color: t.colors.ink,
      paddingVertical: space.sm,
    },
  })
