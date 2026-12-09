import { StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { colorKeys, useTheme, type ColorKey } from '@/theme'

export type IconName = keyof typeof Ionicons.glyphMap

export interface CategoryIconProps {
  icon?: IconName | string | null
  colorKey?: ColorKey | string | null
  size?: number
}

const FALLBACK_ICON: IconName = 'ellipse-outline'

export const isIconName = (name: unknown): name is IconName =>
  typeof name === 'string' && name in Ionicons.glyphMap

const isColorKey = (key: unknown): key is ColorKey =>
  typeof key === 'string' && key in colorKeys

/** A category's `{ fg, bg }` accent in the current scheme; neutral when the key is unknown. */
export function useCategoryAccent(colorKey: string | null | undefined) {
  const { colors, scheme } = useTheme()
  return isColorKey(colorKey)
    ? colorKeys[colorKey][scheme]
    : colors.categoryNeutral
}

/** Tinted rounded square with a glyph. Unknown icon -> generic glyph; unknown colorKey -> neutral. */
export function CategoryIcon({ icon, colorKey, size = 44 }: CategoryIconProps) {
  const { colors, scheme } = useTheme()
  const tone = isColorKey(colorKey)
    ? colorKeys[colorKey][scheme]
    : colors.categoryNeutral
  const name = isIconName(icon) ? icon : FALLBACK_ICON
  return (
    <View
      testID={`category-icon-${name}`}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.box,
        {
          width: size,
          height: size,
          borderRadius: size * 0.3,
          backgroundColor: tone.bg,
        },
      ]}
    >
      <Ionicons name={name} size={Math.round(size * 0.5)} color={tone.fg} />
    </View>
  )
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center' },
})
