import { I18nManager, Pressable, StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'
import { Arc } from './Arc'
import type { IconName } from './CategoryIcon'
import { Numeral } from './Numeral'
import { Text } from './Text'
import { usePress } from './usePress'

export interface ContextBandProps {
  /** Small glyph beside the kicker (e.g. moon at night, sunny by day). */
  icon: IconName
  /** One short word above the title, e.g. "بالليل". */
  kicker?: string
  title: string
  /** Optional big number under the title, e.g. "12". */
  count?: string
  countUnit?: string
  caption?: string
  onPress: () => void
}

/**
 * Home's one time-aware band (Mada "editorial card"): warmSoft fill, a warm
 * arc peeking in from the top-end corner, kicker, title, optional count and
 * caption, and a round warm go-button. The whole band is the button.
 */
export function ContextBand({
  icon,
  kicker,
  title,
  count,
  countUnit,
  caption,
  onPress,
}: ContextBandProps) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const { pressed, handlers } = usePress()
  const label = [title, count ? [count, countUnit].filter(Boolean).join(' ') : null, caption]
    .filter(Boolean)
    .join('. ')
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      {...handlers}
      style={[styles.band, pressed && styles.pressed]}
    >
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={styles.arcClip}
      >
        <Arc size={96} thickness={3} color="warm" opacity={0.8} rotate={-45} style={styles.arc} />
      </View>
      <View style={styles.texts}>
        <View style={styles.kickerRow}>
          <Ionicons name={icon} size={16} color={colors.ink2} />
          {kicker ? (
            <Text variant="label" color="ink2" numberOfLines={1}>
              {kicker}
            </Text>
          ) : null}
        </View>
        <Text variant="heading" numberOfLines={2}>
          {title}
        </Text>
        {count ? <Numeral value={count} unit={countUnit} size="lg" /> : null}
        {caption ? (
          <Text variant="bodySmall" color="ink2" numberOfLines={2}>
            {caption}
          </Text>
        ) : null}
      </View>
      <View style={styles.go}>
        <Ionicons
          name={I18nManager.isRTL ? 'chevron-back' : 'chevron-forward'}
          size={20}
          color={colors.onWarm}
        />
      </View>
    </Pressable>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    band: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      paddingVertical: space.lg,
      paddingHorizontal: space.lg + 2,
      borderRadius: radius.lg,
      backgroundColor: t.colors.warmSoft,
      overflow: 'hidden',
    },
    pressed: { opacity: 0.9, transform: [{ scale: 0.98 }] },
    arcClip: { ...StyleSheet.absoluteFill },
    arc: { position: 'absolute', top: -30, end: 28 },
    texts: { flex: 1, gap: space.xs },
    kickerRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs + 2 },
    go: {
      width: 40,
      height: 40,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.colors.warm,
    },
  })
