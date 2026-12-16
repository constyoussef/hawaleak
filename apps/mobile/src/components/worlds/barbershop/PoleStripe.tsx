import { StyleSheet, View } from 'react-native'
import { useTheme } from '@/theme'
import type { Tint } from '../shared/tint'

/** Stripe pitch and slant of the barber pole. */
const PITCH = 14

/**
 * The world's one motif: a barber pole's diagonal stripes in a narrow column
 * along a card's start edge, clipped by the card. Decorative.
 */
export function PoleStripe({ tint, width = 12 }: { tint: Tint; width?: number }) {
  const { colors } = useTheme()
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.column, { width, backgroundColor: colors.surface }]}
    >
      {Array.from({ length: 16 }, (_, i) => (
        <View key={i} style={[styles.stripe, { top: i * PITCH * 2 - 60, backgroundColor: i % 2 === 0 ? tint.fg : tint.soft }]} />
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  column: { position: 'absolute', top: 0, bottom: 0, start: 0, overflow: 'hidden' },
  stripe: { position: 'absolute', start: -20, end: -20, height: PITCH, transform: [{ rotate: '-35deg' }] },
})
