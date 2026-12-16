import { Image, StyleSheet, View, type LayoutChangeEvent } from 'react-native'
import Animated, { type AnimatedStyle } from 'react-native-reanimated'
import type { StyleProp, ViewStyle } from 'react-native'
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useRouter } from 'expo-router'
import type { PublicPlace } from '@hawaleak/types'
import { useLocale } from '@hawaleak/i18n'
import { SaveButton } from '@/components/ui'
import { useRestaurantsStrings } from '@/i18n/restaurants'
import { Glass } from '@/components/worlds/shared/Glass'
import { glow, linear } from '@/theme/gradients'
import { GLASS, radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'
import { cuisineGlyph, cuisineValue } from './cuisines'

const HIDDEN = {
  accessibilityElementsHidden: true,
  importantForAccessibility: 'no-hide-descendants',
} as const

/**
 * The restaurant page's full-bleed hero: the cover photo (or a glowing cuisine
 * glyph with none), a veil under the buttons, a fade into the canvas, and the
 * back and save buttons. The parent animates it (parallax) through `heroStyle`.
 */
export function Hero({
  place,
  height,
  photo,
  onPhotoError,
  heroStyle,
  onLayout,
  saved,
  saveLabel,
  onToggleSave,
}: {
  place: PublicPlace
  height: number
  photo: boolean
  onPhotoError: () => void
  heroStyle: StyleProp<AnimatedStyle<StyleProp<ViewStyle>>>
  onLayout: (e: LayoutChangeEvent) => void
  saved: boolean
  saveLabel: string
  onToggleSave: () => void
}) {
  const router = useRouter()
  const styles = useThemedStyles(makeStyles)
  const insets = useSafeAreaInsets()
  const { colors } = useTheme()
  const { isRTL } = useLocale()
  const t = useRestaurantsStrings()
  return (
        <View testID="restaurant-hero" onLayout={onLayout} style={{ height }}>
          <Animated.View style={[StyleSheet.absoluteFill, heroStyle]} {...HIDDEN}>
            {photo ? (
              <Image
                testID="restaurant-hero-photo"
                source={{ uri: place.coverImage! }}
                resizeMode="cover"
                onError={() => onPhotoError()}
                style={StyleSheet.absoluteFill}
              />
            ) : (
              <View testID="restaurant-hero-fallback" style={styles.heroPlain}>
                <View style={styles.heroGlow} />
                <MaterialCommunityIcons
                  name={cuisineGlyph(cuisineValue(place))}
                  size={112}
                  color={colors.brandText}
                />
              </View>
            )}
          </Animated.View>
          {photo ? (
            <>
              {/* Veil under the buttons, and the fade into the canvas under the panel. */}
              <View pointerEvents="none" style={[styles.heroTop]} {...HIDDEN} />
              <View pointerEvents="none" style={[styles.heroBottom]} {...HIDDEN} />
            </>
          ) : null}
          <View
            pointerEvents="box-none"
            style={[styles.heroButtons, { paddingTop: insets.top + space.sm }]}
          >
            <Glass
              bar
              radius={radius.pill}
              accessibilityLabel={t.back}
              onPress={() => router.back()}
              style={styles.circle}
            >
              <Ionicons name={isRTL ? 'chevron-forward' : 'chevron-back'} size={24} color={colors.ink} />
            </Glass>
            <Glass bar radius={radius.pill} style={styles.circle}>
              <SaveButton saved={saved} accessibilityLabel={saveLabel} onToggle={onToggleSave} />
            </Glass>
          </View>
        </View>
  )
}

const makeStyles = (_t: Theme) =>
  StyleSheet.create({
    heroPlain: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    heroGlow: {
      position: 'absolute',
      width: 340,
      height: 340,
      experimental_backgroundImage: glow(GLASS.glow[0], GLASS.glow[1]),
    },
    heroTop: {
      position: 'absolute',
      top: 0,
      start: 0,
      end: 0,
      height: 140,
      experimental_backgroundImage: linear('to bottom', [
        [GLASS.scrimTop[0], '0%'],
        [GLASS.scrimTop[1], '100%'],
      ]),
    },
    heroBottom: {
      position: 'absolute',
      bottom: 0,
      start: 0,
      end: 0,
      height: '70%',
      experimental_backgroundImage: linear('to bottom', [
        [GLASS.scrim[0], '0%'],
        [GLASS.scrim[1], '55%'],
        [GLASS.scrim[2], '100%'],
      ]),
    },
    heroButtons: {
      position: 'absolute',
      top: 0,
      start: 0,
      end: 0,
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      paddingHorizontal: space.lg,
    },
    circle: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  })
