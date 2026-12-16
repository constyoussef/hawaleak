import { Ionicons } from '@expo/vector-icons'
import { StyleSheet } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import { useUiStrings } from '@/i18n/ui'
import { haptics } from '@/lib/haptics'
import { MEDIA, useMotion, useTheme, useThemedStyles, type Theme } from '@/theme'
import { AnimatedPressable, useAnimatedPress } from './usePress'

export interface SaveButtonProps {
  saved: boolean
  onToggle: () => void
  /** plain: ink glyph on the canvas. media: over photos (ink veil, white-equivalent glyph). */
  variant?: 'plain' | 'media'
  /** Touch target; both are at least 44. */
  size?: 44 | 48
  accessibilityLabel?: string
}

/** Peak of the save pop: 1 -> 1.18 -> 1. */
const POP_SCALE = 1.18

/**
 * Bookmark toggle: outline when not saved, filled (brandText) when saved. Saving
 * pops the glyph with the `spring.save` spring and a light haptic; un-saving is
 * silent and still. No pop under Reduce Motion. Presentational: the caller owns
 * `saved` and does the mutation in `onToggle`.
 */
export function SaveButton({
  saved,
  onToggle,
  variant = 'plain',
  size = 44,
  accessibilityLabel,
}: SaveButtonProps) {
  const { colors } = useTheme()
  const ui = useUiStrings()
  const resolvedLabel = accessibilityLabel ?? ui.save
  const styles = useThemedStyles(makeStyles)
  const { reduced, timing, spring } = useMotion()
  const { handlers, animatedStyle } = useAnimatedPress()
  const pop = useSharedValue(1)
  const popStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pop.value }],
  }))
  const media = variant === 'media'
  const color = media ? MEDIA.ink : saved ? colors.brandText : colors.ink

  const onPress = () => {
    if (!saved) {
      haptics.light()
      if (!reduced && spring) {
        pop.value = withSequence(
          withTiming(POP_SCALE, timing('fast')),
          withSpring(1, spring),
        )
      }
    }
    onToggle()
  }

  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={resolvedLabel}
      accessibilityState={{ selected: saved }}
      onPress={onPress}
      {...handlers}
      style={[
        styles.base,
        { width: size, height: size, borderRadius: size / 2 },
        media && styles.media,
        animatedStyle,
      ]}
    >
      <Animated.View style={popStyle}>
        <Ionicons
          name={saved ? 'bookmark' : 'bookmark-outline'}
          size={22}
          color={color}
        />
      </Animated.View>
    </AnimatedPressable>
  )
}

const makeStyles = (_t: Theme) =>
  StyleSheet.create({
    base: { alignItems: 'center', justifyContent: 'center' },
    media: {
      backgroundColor: MEDIA.veil,
      borderWidth: 1,
      borderColor: MEDIA.chipBorder,
    },
  })
