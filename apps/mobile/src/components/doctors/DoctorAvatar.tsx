import { StyleSheet, View } from 'react-native'
import { PlaceType } from '@hawaleak/types'
import { Text, useCategoryAccent } from '@/components/ui'
import { builtinCategory } from '@/lib/categories'

const CLINIC_COLOR = builtinCategory(PlaceType.CLINIC).colorKey

/** The first letter of the doctor's name, without the Arabic "Dr." prefix. */
export function doctorInitial(name: string): string {
  const base = name
    .replace(/^(\u062f\.|\u062f\u0643\u062a\u0648\u0631|\u062f\s)\s*/, '')
    .trim()
  return Array.from(base)[0] ?? ''
}

/**
 * Initial on a disc in the clinic tint (the doctor has no photo). Decorative:
 * the name is always read next to it.
 */
export function DoctorAvatar({ name, size = 48 }: { name: string; size?: 48 | 72 }) {
  const accent = useCategoryAccent(CLINIC_COLOR)
  return (
    <View
      testID="doctor-avatar"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.disc,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: accent.bg },
      ]}
    >
      <Text
        variant={size === 72 ? 'largeHeading' : 'heading'}
        dense
        style={[styles.letter, { color: accent.fg }]}
      >
        {doctorInitial(name)}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  disc: { alignItems: 'center', justifyContent: 'center' },
  letter: { textAlign: 'center', includeFontPadding: false },
})
