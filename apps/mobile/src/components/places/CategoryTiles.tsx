import { Pressable, StyleSheet, View } from 'react-native'
import type { Category } from '@hawaleak/types'
import { AppText, CategoryIcon } from '@/components/ui'
import { FONT, radius, space, useThemedStyles, type Theme } from '@/theme'

/** Category tiles in a 4-column grid: literal icon + word, one accent colour each. */
export function CategoryTiles({
  categories,
  onPress,
  onDoctorsPress,
}: {
  categories: Category[]
  onPress: (category: Category) => void
  /** When set, a doctors tile follows the first category that has doctors. */
  onDoctorsPress?: () => void
}) {
  const styles = useThemedStyles(makeStyles)
  const tile = (
    key: string,
    label: string,
    icon: string,
    colorKey: string,
    onTilePress: () => void,
  ) => (
    <Pressable
      key={key}
      style={styles.tile}
      onPress={onTilePress}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <CategoryIcon icon={icon} colorKey={colorKey} size={48} />
      <AppText variant="label" dense numberOfLines={1} style={styles.label}>
        {label}
      </AppText>
    </Pressable>
  )
  return (
    <View style={styles.grid}>
      {categories.flatMap((c) => {
        const main = tile(c.slug, c.pluralAr, c.icon, c.colorKey, () => onPress(c))
        const doctorsHere = onDoctorsPress && c.id === categories.find((x) => x.supportsDoctors)?.id
        if (!doctorsHere) return [main]
        return [main, tile('doctors', 'دكاترة', 'people', c.colorKey, onDoctorsPress)]
      })}
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
    tile: {
      flexBasis: '22.5%',
      flexGrow: 0,
      minHeight: 96,
      alignItems: 'center',
      justifyContent: 'center',
      gap: space.sm,
      paddingVertical: space.md,
      paddingHorizontal: space.xs,
      borderRadius: radius.md,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.separator,
    },
    label: { fontFamily: FONT.semibold, textAlign: 'center' },
  })
