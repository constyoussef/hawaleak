import { StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { Text } from '@/components/ui'
import { AnimatedPressable, useAnimatedPress } from '@/components/ui/usePress'
import { useSearchStrings } from '@/i18n/search'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'

/**
 * The home's main action: a large search bar (64 high) with the action
 * colour on its search button. Tapping it opens the search screen.
 */
export function HomeSearch({ placeholder, onPress }: { placeholder: string; onPress: () => void }) {
  const { colors } = useTheme()
  const s = useSearchStrings()
  const styles = useThemedStyles(makeStyles)
  const { handlers, animatedStyle } = useAnimatedPress()
  return (
    <AnimatedPressable
      accessibilityRole="search"
      accessibilityLabel={s.homeSearchLabel}
      accessibilityHint={placeholder}
      onPress={onPress}
      {...handlers}
      style={[styles.bar, animatedStyle]}
    >
      <View style={styles.button}>
        <Ionicons name="search" size={24} color={colors.onBrand} />
      </View>
      <Text variant="bodyLarge" color="ink2" numberOfLines={1} style={styles.text}>
        {placeholder}
      </Text>
    </AnimatedPressable>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    bar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      minHeight: 68,
      paddingStart: space.sm,
      paddingEnd: space.xl,
      borderRadius: radius.pill,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.separator,
      ...t.elevation.raised,
    },
    text: { flex: 1 },
    button: {
      width: 52,
      height: 52,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.colors.brand,
    },
  })
