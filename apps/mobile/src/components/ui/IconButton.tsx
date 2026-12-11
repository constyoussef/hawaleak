import {
  StyleSheet,
  type StyleProp,
  type ViewStyle,
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { MEDIA, useTheme, useThemedStyles, type Theme } from '@/theme'
import { AnimatedPressable, useAnimatedPress } from './usePress'

export interface IconButtonProps {
  icon: keyof typeof Ionicons.glyphMap
  onPress?: () => void
  accessibilityLabel: string
  /** media: over photos and video (ink veil, white icon). */
  variant?: 'default' | 'media'
  size?: number
  iconSize?: number
  /** Overrides the icon colour (e.g. accent when active). */
  color?: string
  style?: StyleProp<ViewStyle>
}

/** 44pt circle with an icon: transparent over the canvas (ink glyph), or an ink veil over photos. */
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
  const { pressed, handlers, animatedStyle } = useAnimatedPress()
  const media = variant === 'media'
  return (
    <AnimatedPressable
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
        animatedStyle,
        style,
      ]}
    >
      <Ionicons
        name={icon}
        size={iconSize}
        color={color ?? (media ? MEDIA.ink : colors.ink)}
      />
    </AnimatedPressable>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    base: { alignItems: 'center', justifyContent: 'center' },
    plain: { backgroundColor: 'transparent' },
    plainPressed: { backgroundColor: t.colors.surface2 },
    media: {
      backgroundColor: MEDIA.veil,
      borderWidth: 1,
      borderColor: MEDIA.chipBorder,
    },
    mediaPressed: { opacity: 0.7 },
  })
