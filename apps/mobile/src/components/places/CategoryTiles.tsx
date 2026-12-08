import { Pressable, StyleSheet, View } from 'react-native'
import { PlaceType } from '@hawaleak/types'
import { AppText, CategoryIcon } from '@/components/ui'
import { FONT, radius, space, useThemedStyles, type Theme } from '@/theme'
import { CATEGORY_META, categoryColorKey } from '@/lib/categories'

/** Category tiles in a 4-column grid: literal icon + word, one accent colour each. */
export function CategoryTiles({
  types,
  onPress,
  onDoctorsPress,
}: {
  types: PlaceType[]
  onPress: (type: PlaceType) => void
  /** When set, a doctors tile follows the clinics tile. */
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
      {types.flatMap((type) => {
        const meta = CATEGORY_META[type]
        const main = tile(type, meta.label, meta.icon, categoryColorKey(type), () =>
          onPress(type),
        )
        if (type !== PlaceType.CLINIC || !onDoctorsPress) return [main]
        return [
          main,
          tile('doctors', 'دكاترة', 'people', categoryColorKey(type), onDoctorsPress),
        ]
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
