import { StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useLocale } from '@hawaleak/i18n'
import type { Category } from '@hawaleak/types'
import { isIconName, Text } from '@/components/ui'
import { AnimatedPressable, useAnimatedPress } from '@/components/ui/usePress'
import { useWorldTint } from '@/components/worlds/useWorldTint'
import { radius, space, useThemedStyles, type Theme } from '@/theme'

/**
 * Before the first letter: what you can look for, as the app's own
 * categories (every active one, in admin order). Each is a quiet tinted row
 * with its glyph; tapping opens that category's world.
 */
export function CategoryShortcuts({
  categories,
  onPress,
}: {
  categories: Category[]
  onPress: (c: Category) => void
}) {
  const styles = useThemedStyles(makeStyles)
  return (
    <View style={styles.grid}>
      {[...categories]
        .sort((a, b) => a.sort - b.sort)
        .map((c) => (
          <Shortcut key={c.slug} category={c} onPress={() => onPress(c)} />
        ))}
    </View>
  )
}

function Shortcut({ category, onPress }: { category: Category; onPress: () => void }) {
  const styles = useThemedStyles(makeStyles)
  const { locale } = useLocale()
  const tint = useWorldTint(category)
  const label = locale === 'en' ? category.pluralEn || category.pluralAr : category.pluralAr
  const { handlers, animatedStyle } = useAnimatedPress()
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      {...handlers}
      style={[styles.item, { backgroundColor: tint.soft }, animatedStyle]}
    >
      <Ionicons name={isIconName(category.icon) ? category.icon : 'ellipse-outline'} size={26} color={tint.fg} />
      <Text variant="label" dense numberOfLines={2} style={styles.label}>
        {label}
      </Text>
    </AnimatedPressable>
  )
}

const makeStyles = (_t: Theme) =>
  StyleSheet.create({
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
    item: {
      flexBasis: '48%',
      flexGrow: 1,
      minHeight: 60,
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      paddingHorizontal: space.lg,
      paddingVertical: space.sm,
      borderRadius: radius.lg,
    },
    label: { flex: 1 },
  })
