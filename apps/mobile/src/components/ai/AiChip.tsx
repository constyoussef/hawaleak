import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { Text } from '@/components/ui'
import { haptics } from '@/lib/haptics'
import {
  ACCENT,
  radius,
  space,
  useTheme,
  useThemedStyles,
  type Theme,
} from '@/theme'
import { PressScale } from './PressScale'

export interface AiChipProps {
  label: string
  icon?: keyof typeof Ionicons.glyphMap
  selected?: boolean
  disabled?: boolean
  /** A small logo-pink dot before the label (the trace chip's mark). */
  dot?: boolean
  style?: StyleProp<ViewStyle>
  onPress?: () => void
}

/** The app's Chip look with the iOS press (scale 0.97, snappy spring). Touch target 44 with the hit slop. */
export function AiChip({
  label,
  icon,
  selected = false,
  disabled = false,
  dot = false,
  style,
  onPress,
}: AiChipProps) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const fg = selected ? colors.brandText : colors.ink2
  return (
    <PressScale
      accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      hitSlop={4}
      onPress={() => {
        haptics.selection()
        onPress?.()
      }}
      style={[
        styles.chip,
        selected && styles.selected,
        disabled && styles.disabled,
        style,
      ]}
    >
      {dot ? <View style={styles.dot} /> : null}
      {icon ? <Ionicons name={icon} size={16} color={fg} /> : null}
      <Text variant="label" dense color={selected ? 'brandText' : 'ink2'}>
        {label}
      </Text>
    </PressScale>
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
    disabled: { opacity: 0.45 },
    dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: ACCENT.pink },
  })
