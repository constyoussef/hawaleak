import {
  Pressable,
  StyleSheet,
  type StyleProp,
  type ViewStyle,
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'
import { AppText } from './AppText'
import { usePress } from './usePress'

export interface ChipProps {
  label: string
  selected?: boolean
  onPress?: () => void
  icon?: keyof typeof Ionicons.glyphMap
  style?: StyleProp<ViewStyle>
}

/** Filter chip: selected is brandSoft with an accent label, unselected is surface with a hairline. */
export function Chip({
  label,
  selected = false,
  onPress,
  icon,
  style,
}: ChipProps) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const { pressed, handlers } = usePress()
  const fg = selected ? colors.accent : colors.ink2
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      {...handlers}
      style={[
        styles.chip,
        selected && styles.selected,
        pressed && !selected && styles.pressed,
        style,
      ]}
    >
      {selected && !icon ? (
        <Ionicons name="checkmark" size={16} color={fg} />
      ) : null}
      {icon ? <Ionicons name={icon} size={16} color={fg} /> : null}
      <AppText variant="label" color={selected ? 'accent' : 'ink2'}>
        {label}
      </AppText>
    </Pressable>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.xs + 2,
      minHeight: 44,
      paddingHorizontal: space.lg,
      borderRadius: radius.pill,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.hairline,
    },
    selected: {
      backgroundColor: t.colors.brandSoft,
      borderColor: t.colors.accent,
    },
    pressed: { backgroundColor: t.colors.surface2 },
  })
