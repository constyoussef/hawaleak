import { Pressable, StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'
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

/** The big owner open/closed card: openSoft when on, a 72x40 track with a thumb. */
export function Toggle({
  value,
  onChange,
  title,
  subtitle,
  disabled = false,
  accessibilityLabel,
}: ToggleProps) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const sub = value ? subtitle?.on : subtitle?.off
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel ?? (value ? title.on : title.off)}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      onPress={() => onChange(!value)}
      style={[styles.card, value ? styles.cardOn : styles.cardOff, disabled && styles.disabled]}
    >
      <View style={styles.texts}>
        <Text variant="title2" color={value ? 'open' : 'ink'}>
          {value ? title.on : title.off}
        </Text>
        {sub ? (
          <Text variant="caption" color="ink2">
            {sub}
          </Text>
        ) : null}
      </View>
      <View style={[styles.track, value ? styles.trackOn : styles.trackOff]}>
        <View style={[styles.thumb,]}>
          {value ? <Ionicons name="checkmark" size={18} color={colors.open} /> : null}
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
      width: 72,
      height: 40,
      borderRadius: radius.pill,
      padding: space.xs,
      justifyContent: 'center',
      direction: 'ltr',
    },
    trackOn: { backgroundColor: t.colors.open, alignItems: 'flex-end' },
    trackOff: { backgroundColor: t.colors.surface3, alignItems: 'flex-start' },
    thumb: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: t.colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
      ...t.elevation.card,
    },
  })
