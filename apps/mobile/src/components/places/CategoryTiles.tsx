import { StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import type { PlaceType } from '@hawaleak/types'
import {
  FONT,
  radius,
  space,
  useTheme,
  useThemedStyles,
  type Theme,
} from '@/theme'
import { CATEGORY_META, categoryKey } from '@/lib/categories'

/** Big category tiles: literal icon + word, one accent colour each. */
export function CategoryTiles({
  types,
  onPress,
}: {
  types: PlaceType[]
  onPress: (type: PlaceType) => void
}) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  return (
    <View style={styles.grid}>
      {types.map((type) => {
        const accent = colors.category[categoryKey(type)]
        const meta = CATEGORY_META[type]
        return (
          <TouchableOpacity
            key={type}
            style={styles.tile}
            activeOpacity={0.85}
            onPress={() => onPress(type)}
            accessibilityRole="button"
            accessibilityLabel={meta.label}
          >
            <View style={[styles.iconWrap, { backgroundColor: accent.bg }]}>
              <Ionicons name={meta.icon} size={30} color={accent.fg} />
            </View>
            <Text style={styles.label}>{meta.label}</Text>
          </TouchableOpacity>
        )
      })}
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md - 2 },
    tile: {
      flexBasis: '30%',
      flexGrow: 1,
      minHeight: 104,
      alignItems: 'center',
      justifyContent: 'center',
      gap: space.sm,
      paddingVertical: space.md,
      borderRadius: radius.lg,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.hairline,
      ...t.elevation.card,
    },
    iconWrap: {
      width: 56,
      height: 56,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    label: {
      color: t.colors.ink,
      fontFamily: FONT.bold,
      writingDirection: 'rtl',
      fontSize: 15,
    },
  })
