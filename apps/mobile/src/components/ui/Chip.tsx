import {
  StyleSheet,
  type StyleProp,
  type ViewStyle,
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'
import { Text } from './Text'
import { haptics } from '@/lib/haptics'
import { AnimatedPressable, useAnimatedPress } from './usePress'

export interface ChipProps {
  label: string
  selected?: boolean
  onPress?: () => void
  disabled?: boolean
  icon?: keyof typeof Ionicons.glyphMap
  style?: StyleProp<ViewStyle>
}

/** Filter chip: selected is brandSoft with an accent label, unselected is surface with a hairline. */
export function Chip({
  label,
  selected = false,
  onPress,
  disabled = false,
  icon,
  style,
}: ChipProps) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const { pressed, handlers, animatedStyle } = useAnimatedPress()
  const fg = selected ? colors.brandText : colors.ink2
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={() => {
        haptics.selection()
        onPress?.()
      }}
      hitSlop={4}
      {...handlers}
      style={[
        styles.chip,
        selected && styles.selected,
        pressed && !selected && styles.pressed,
        animatedStyle,
        disabled && styles.disabled,
        style,
      ]}
    >
      {selected && !icon ? (
        <Ionicons testID="chip-check" name="checkmark" size={16} color={fg} />
      ) : null}
      {icon ? <Ionicons name={icon} size={16} color={fg} /> : null}
      <Text variant="label" dense color={selected ? 'brandText' : 'ink2'}>
        {label}
      </Text>
    </AnimatedPressable>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.xs + 2,
      minHeight: 36,
      paddingVertical: space.xs,
      paddingHorizontal: space.lg,
      borderRadius: radius.pill,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.separator,
    },
    selected: {
      backgroundColor: t.colors.brandSoft,
      borderColor: t.colors.brandSoft,
    },
    pressed: { backgroundColor: t.colors.surface2 },
    disabled: { opacity: 0.45 },
  })
