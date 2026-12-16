import { StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { radius, useTheme, useThemedStyles, type Theme } from '@/theme'

/** The one icon container of the account tab: 36pt rounded square, brand tint (or danger). */
export function RowIcon({
  name,
  tone = 'brand',
}: {
  name: keyof typeof Ionicons.glyphMap
  tone?: 'brand' | 'danger'
}) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const danger = tone === 'danger'
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.box, danger && styles.danger]}
    >
      <Ionicons name={name} size={20} color={danger ? colors.danger : colors.brandText} />
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    box: {
      width: 36,
      height: 36,
      borderRadius: radius.md,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.colors.brandSoft,
    },
    danger: { backgroundColor: t.colors.dangerSoft },
  })
