import { StyleSheet, View, useWindowDimensions } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { Text } from '@/components/ui'
import { AnimatedPressable, useAnimatedPress } from '@/components/ui/usePress'
import { haptics } from '@/lib/haptics'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'
import type { Tint } from '../shared/tint'
import type { FlagKey } from '../shared/useWorldFilters'

export interface ServiceCheck {
  id: string
  label: string
  icon: keyof typeof Ionicons.glyphMap
  /** A browse flag (open now, 24 hours, delivery)... */
  flag?: FlagKey
  /** ...or a filterable field value. */
  attr?: { key: string; value: string }
}

const GAP = space.sm

/**
 * Large check-style filters: a glyph, the service in words, and a check box.
 * Two to a row (one with big text), 56 high. Selected = tint wash, tint
 * edge and a filled check (never colour alone).
 */
export function ServiceChecks({
  checks,
  selected,
  onToggle,
  tint,
}: {
  checks: ServiceCheck[]
  selected: (c: ServiceCheck) => boolean
  onToggle: (c: ServiceCheck) => void
  tint: Tint
}) {
  const styles = useThemedStyles(makeStyles)
  const { fontScale } = useWindowDimensions()
  const single = fontScale >= 1.3
  return (
    <View style={styles.grid}>
      {checks.map((c) => (
        <Check
          key={c.id}
          check={c}
          on={selected(c)}
          tint={tint}
          onPress={() => onToggle(c)}
          style={single ? styles.full : styles.half}
        />
      ))}
    </View>
  )
}

function Check({
  check,
  on,
  tint,
  onPress,
  style,
}: {
  check: ServiceCheck
  on: boolean
  tint: Tint
  onPress: () => void
  style: object
}) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const { handlers, animatedStyle } = useAnimatedPress()
  return (
    <AnimatedPressable
      accessibilityRole="checkbox"
      accessibilityLabel={check.label}
      accessibilityState={{ checked: on }}
      onPress={() => {
        haptics.selection()
        onPress()
      }}
      {...handlers}
      style={[
        styles.check,
        style,
        on ? { backgroundColor: tint.soft, borderColor: tint.fg } : { backgroundColor: colors.surface, borderColor: colors.separator },
        animatedStyle,
      ]}
    >
      <Ionicons name={check.icon} size={24} color={on ? tint.fg : colors.ink2} />
      <Text variant="label" dense numberOfLines={2} style={styles.label}>
        {check.label}
      </Text>
      <View style={[styles.box, on ? { backgroundColor: tint.solid, borderColor: tint.solid } : { borderColor: colors.ink3 }]}>
        {on ? <Ionicons name="checkmark" size={16} color={tint.onSolid} /> : null}
      </View>
    </AnimatedPressable>
  )
}

const makeStyles = (_t: Theme) =>
  StyleSheet.create({
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
    half: { flexBasis: '48%', flexGrow: 1 },
    full: { flexBasis: '100%' },
    check: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      minHeight: 60,
      paddingHorizontal: space.lg,
      paddingVertical: space.sm,
      borderRadius: radius.lg,
      borderWidth: 1,
    },
    label: { flex: 1 },
    box: {
      width: 24,
      height: 24,
      borderRadius: radius.xs,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
  })
