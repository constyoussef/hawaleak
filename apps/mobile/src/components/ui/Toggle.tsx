import { Pressable, StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { inversePalette, radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'
import { haptics } from '@/lib/haptics'
import { Text } from './Text'

export interface ToggleProps {
  value: boolean
  onChange: (next: boolean) => void
  /** Title per state, e.g. "فاتح الآن" / "مقفول الآن". */
  title: { on: string; off: string }
  subtitle?: { on?: string; off?: string }
  disabled?: boolean
  accessibilityLabel?: string
}

/** The big owner open/closed card: openSoft when on, a 52x32 track (open / surface3) with a 24 onBrand knob. */
export function Toggle({
  value,
  onChange,
  title,
  subtitle,
  disabled = false,
  accessibilityLabel,
}: ToggleProps) {
  const { colors, scheme } = useTheme()
  // The knob is white in both schemes, so the tick needs the light palette's green.
  const tick = scheme === 'dark' ? inversePalette(scheme).open : colors.open
  const styles = useThemedStyles(makeStyles)
  const sub = value ? subtitle?.on : subtitle?.off
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel ?? (value ? title.on : title.off)}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      onPress={() => {
        haptics.light()
        onChange(!value)
      }}
      style={[styles.card, value ? styles.cardOn : styles.cardOff, disabled && styles.disabled]}
    >
      <View style={styles.texts}>
        <Text variant="sectionHeading" color={value ? 'open' : 'ink'}>
          {value ? title.on : title.off}
        </Text>
        {sub ? (
          <Text variant="caption" color="ink2">
            {sub}
          </Text>
        ) : null}
      </View>
      <View style={[styles.track, value ? styles.trackOn : styles.trackOff]}>
        <View style={styles.thumb}>
          {value ? <Ionicons name="checkmark" size={16} color={tick} /> : null}
        </View>
      </View>
    </Pressable>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.lg,
      minHeight: 88,
      padding: space.lg,
      borderRadius: radius.lg,
      borderWidth: 1,
    },
    cardOn: { backgroundColor: t.colors.openSoft, borderColor: t.colors.open },
    cardOff: { backgroundColor: t.colors.surface, borderColor: t.colors.separator },
    disabled: { opacity: 0.5 },
    texts: { flex: 1, gap: space.xs },
    track: {
      width: 52,
      height: 32,
      borderRadius: radius.pill,
      padding: space.xs,
      justifyContent: 'center',
      direction: 'ltr',
    },
    trackOn: { backgroundColor: t.colors.open, alignItems: 'flex-end' },
    trackOff: { backgroundColor: t.colors.surface3, alignItems: 'flex-start' },
    thumb: {
      width: 24,
      height: 24,
      borderRadius: 12,
      backgroundColor: t.colors.onBrand,
      alignItems: 'center',
      justifyContent: 'center',
      ...t.elevation.card,
    },
  })
