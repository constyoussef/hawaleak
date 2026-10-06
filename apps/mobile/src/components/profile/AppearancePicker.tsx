import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { Glass } from '@/components/glass'
import { useTheme, useThemedStyles, type Theme } from '@/theme'
import { useThemeStore, type ThemePreference } from '@/store/useThemeStore'

const OPTIONS: { value: ThemePreference; label: string; icon: string }[] = [
  { value: 'system', label: 'تلقائي', icon: 'phone-portrait-outline' },
  { value: 'light', label: 'فاتح', icon: 'sunny-outline' },
  { value: 'dark', label: 'داكن', icon: 'moon-outline' },
]

/** System / Light / Dark switch. "System" follows the phone's setting. */
export function AppearancePicker() {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const preference = useThemeStore((s) => s.preference)
  const setPreference = useThemeStore((s) => s.setPreference)

  return (
    <View style={styles.wrapper}>
      <Text style={styles.heading}>المظهر</Text>
      <Glass level="regular" radius={18} style={styles.track}>
        <View style={styles.row} accessibilityRole="radiogroup">
          {OPTIONS.map((o) => {
            const selected = preference === o.value
            return (
              <Pressable
                key={o.value}
                onPress={() => setPreference(o.value)}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                style={({ pressed }) => [
                  styles.segment,
                  selected && styles.segmentSelected,
                  pressed && { transform: [{ scale: 0.97 }] },
                ]}
              >
                <Ionicons
                  name={o.icon as any}
                  size={18}
                  color={selected ? colors.onBrand : colors.ink2}
                />
                <Text style={[styles.label, selected && styles.labelSelected]}>{o.label}</Text>
              </Pressable>
            )
          })}
        </View>
      </Glass>
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    wrapper: {
      width: '100%',
      gap: 8,
    },
    heading: {
      color: t.colors.ink2,
      fontSize: 13,
      fontWeight: '700',
      textAlign: 'right',
    },
    track: {
      padding: 4,
    },
    row: {
      flexDirection: 'row',
      gap: 4,
    },
    segment: {
      flex: 1,
      minHeight: 44,
      borderRadius: 14,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
    },
    // Solid (not glass) inside the glass track — never nest glass.
    segmentSelected: {
      backgroundColor: t.colors.brand,
    },
    label: {
      color: t.colors.ink2,
      fontSize: 14,
      fontWeight: '600',
    },
    labelSelected: {
      color: t.colors.onBrand,
      fontWeight: '800',
    },
  })
