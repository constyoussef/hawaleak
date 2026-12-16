import { Image, StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { Text } from '@/components/ui'
import { AnimatedPressable, useAnimatedPress } from '@/components/ui/usePress'
import { Glass } from '@/components/worlds/shared/Glass'
import { useRestaurantsStrings } from '@/i18n/restaurants'
import { linear } from '@/theme/gradients'
import { GLASS, radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'

/** The menu photo as a card: cropped from the top, a bottom scrim, and a glass pill that says what a tap does. */
export function MenuCard({ uri, onPress }: { uri: string; onPress: () => void }) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const t = useRestaurantsStrings()
  const { handlers, animatedStyle } = useAnimatedPress()
  return (
    <AnimatedPressable
      testID="menu-card"
      accessibilityRole="button"
      accessibilityLabel={t.openMenu}
      onPress={onPress}
      {...handlers}
      style={[styles.menuCard, animatedStyle]}
    >
      {/* Taller than the card, pinned to the top: the card shows the top of the menu. */}
      <Image source={{ uri }} resizeMode="cover" style={styles.menuImage} />
      <View pointerEvents="none" style={styles.menuScrim} />
      <Glass strong radius={radius.pill} style={styles.menuPill}>
        <Ionicons name="expand-outline" size={20} color={colors.ink} />
        <Text variant="label" dense>
          {t.openMenu}
        </Text>
      </Glass>
    </AnimatedPressable>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    menuCard: {
      height: 280,
      borderRadius: radius.xl,
      overflow: 'hidden',
      backgroundColor: t.colors.surface2,
      borderWidth: 1,
      borderColor: GLASS.border,
    },
    menuImage: { position: 'absolute', top: 0, start: 0, end: 0, height: 640 },
    // Reaches 1px past the card so no edge line shows under it.
    menuScrim: {
      position: 'absolute',
      bottom: -1,
      start: 0,
      end: 0,
      height: '76%',
      experimental_backgroundImage: linear('to bottom', [
        [GLASS.scrim[0], '0%'],
        [GLASS.scrim[1], '55%'],
        [GLASS.scrim[2], '100%'],
      ]),
    },
    menuPill: {
      position: 'absolute',
      bottom: space.lg,
      alignSelf: 'center',
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      minHeight: 48,
      paddingHorizontal: space.xl,
    },
  })
