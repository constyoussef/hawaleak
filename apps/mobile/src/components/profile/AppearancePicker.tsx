import { StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { Surface } from '@/components/ui'
import {
  radius,
  space,
  typeScale,
  useTheme,
  useThemedStyles,
  type Theme,
} from '@/theme'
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
      <Surface variant="sunken" radius={radius.lg} style={styles.track}>
        <View style={styles.row} accessibilityRole="radiogroup">
          {OPTIONS.map((o) => {
            const selected = preference === o.value
            return (
              // Static styles: NativeWind's css-interop drops Pressable's style function.
              <TouchableOpacity
                key={o.value}
                onPress={() => setPreference(o.value)}
                activeOpacity={0.8}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                style={[styles.segment, selected && styles.segmentSelected]}
              >
                <Ionicons
                  name={o.icon as any}
                  size={18}
                  color={selected ? colors.onBrand : colors.ink2}
                />
                <Text style={[styles.label, selected && styles.labelSelected]}>
                  {o.label}
                </Text>
              </TouchableOpacity>
            )
          })}
        </View>
      </Surface>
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
      ...typeScale.label,
      color: t.colors.ink2,
    },
    track: {
      padding: space.xs,
    },
    row: {
      alignSelf: 'stretch',
      flexDirection: 'row',
      gap: space.xs,
    },
    segment: {
      flex: 1,
      minHeight: 44,
      borderRadius: radius.md,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: space.xs + 2,
    },
    segmentSelected: {
      backgroundColor: t.colors.brand,
    },
    label: {
      ...typeScale.label,
      color: t.colors.ink2,
    },
    labelSelected: {
      fontFamily: typeScale.headline.fontFamily,
      color: t.colors.onBrand,
    },
  })
