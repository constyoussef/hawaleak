import {
  Pressable,
  StyleSheet,
  type StyleProp,
  type ViewStyle,
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { MEDIA, useTheme, useThemedStyles, type Theme } from '@/theme'
import { usePress } from './usePress'

export interface IconButtonProps {
  icon: keyof typeof Ionicons.glyphMap
  onPress?: () => void
  accessibilityLabel: string
  /** media: over photos and video (dark chip, white icon). */
  variant?: 'default' | 'media'
  size?: number
  iconSize?: number
  /** Overrides the icon colour (e.g. accent when active). */
  color?: string
  style?: StyleProp<ViewStyle>
}

/** 44pt solid circle with an icon. */
export function IconButton({
  icon,
  onPress,
  accessibilityLabel,
  variant = 'default',
  size = 44,
  iconSize = 22,
  color,
  style,
}: IconButtonProps) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const { pressed, handlers } = usePress()
  const media = variant === 'media'
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      hitSlop={Math.max(0, (44 - size) / 2)}
      {...handlers}
      style={[
        styles.base,
        { width: size, height: size, borderRadius: size / 2 },
        media ? styles.media : styles.plain,
        media ? pressed && styles.mediaPressed : pressed && styles.plainPressed,
        style,
      ]}
    >
      <Ionicons
        name={icon}
        size={iconSize}
        color={color ?? (media ? MEDIA.ink : colors.ink)}
      />
    </Pressable>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    base: { alignItems: 'center', justifyContent: 'center' },
    plain: {
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.separator,
      ...t.elevation.card,
    },
    plainPressed: { backgroundColor: t.colors.surface2 },
    media: {
      backgroundColor: MEDIA.chip,
      borderWidth: 1,
      borderColor: MEDIA.chipBorder,
    },
    mediaPressed: { opacity: 0.7 },
  })
