import { StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { radius, useTheme, useThemedStyles, type Theme } from '@/theme'

/** The one icon container of the account tab: 32pt rounded square, brand tint (or danger). */
export function RowIcon({
  name,
  tone = 'brand',
  solid = false,
}: {
  name: keyof typeof Ionicons.glyphMap
  tone?: 'brand' | 'danger'
  /** Solid brand tile (the one primary action of the tab). */
  solid?: boolean
}) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const danger = tone === 'danger'
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.box, danger && styles.danger, solid && styles.solid]}
    >
      <Ionicons name={name} size={18} color={solid ? colors.onBrand : danger ? colors.danger : colors.brandText} />
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    box: {
      width: 32,
      height: 32,
      borderRadius: radius.md,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.colors.brandSoft,
    },
    solid: { backgroundColor: t.colors.brand },
    danger: { backgroundColor: t.colors.dangerSoft },
  })
